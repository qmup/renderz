/**
 * Resumable backfill of all unfinished non-declined FC Mobile VN programs from
 * `https://vn.fcmhub.com/programs/<slug>` into Postgres + R2.
 *
 * Designed to run safely in the background on the Windows VPS without colliding
 * with `renderz-catalog-full` / `renderz-catalog-head` (shares `catalog-sync.lock`)
 * and without hitting FCMHub's rolling rate limit (~1,200 req/hr).
 *
 * Order of execution:
 *   1. Missing VN-exclusive programs (`VJ26`, `LNYV26`, `V_ALLSTAR`).
 *   2. 0%-synced non-declined event programs (newest -> oldest).
 *   3. Partially-synced event programs (`SUMMERSPECIAL`, `RECORDHOLDERS`,
 *      `UEL26`, `UECL26`, `PITCHPERFECT`, `TOTS26`, `TOPDUOS26`, `UCL26`,
 *      `GINGA26`, `FS26`, `GE26`).
 *   4. `TWG26` (large program, ~171 pages).
 *   5. Nearly-complete recent programs (`VTF26`, `SCREAMTEAM27`, `ANN27`,
 *      `SS27`, `RV27`, `CHAMPIONS26`, `NUMERO26`, `BD27`, `UB27`) to catch
 *      any remaining VN cards.
 *   6. Cross-event pools (`HOFS`, `HEROS8`, `ICONS`) to fill remaining non-declined
 *      Icon/Hero/Classic cards.
 *
 * Usage:
 *   npx --yes tsx --env-file=.env.local scripts/sync-remaining-fcmhub-programs.ts
 *   npx --yes tsx --env-file=.env.local scripts/sync-remaining-fcmhub-programs.ts --reset
 */
import { mkdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { asc, inArray, sql } from "drizzle-orm";
import { isPostgresConfigured } from "../src/db/database-config";
import { ensurePlayerColorColumns } from "../src/db/player-columns";
import { ensurePlayerListIndexes } from "../src/db/player-list-indexes";
import { ensurePlayerSearchIndex } from "../src/db/player-search";
import { getPostgresDb } from "../src/db/postgres";
import { fcmhubPrograms, playerAssets } from "../src/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "../src/db/vn-lock-guard";
import { backfillMissingEventProgramIds } from "../src/lib/catalog/event-program-resolver";
import {
  planCatalogUploads,
  type CatalogUploadCandidate,
} from "../src/lib/catalog/object-keys";
import {
  isCrossEventProgram,
  programLogoSlug,
  programLogoUpstreamUrl,
} from "../src/lib/catalog/programs";
import { getPlayerCatalog } from "../src/lib/catalog/runtime";
import {
  CATALOG_OBJECT_CACHE_CONTROL,
  catalogBucket,
  createS3Client,
  objectExists,
  uploadCatalogObjects,
} from "../src/lib/catalog/s3-uploads";
import { isDeclinedSyncProgram } from "../src/lib/catalog/sync-programs";
import {
  isPlayerCardImageKind,
  isPlayerLoopImageKind,
} from "../src/lib/domain/player";
import { FcmhubClient } from "../src/lib/providers/fcmhub/client";
import {
  loadManuallyEditedPlayerIds,
  upsertFcmhubCardBatch,
  type SkillTreeTemplates,
} from "../src/lib/providers/fcmhub/sync-players";
import { fetchAllowlistedImage } from "../src/lib/providers/renderz/image-proxy";

const CHECKPOINT_PATH = path.join(
  process.cwd(),
  "sync-remaining-fcmhub-checkpoint.json",
);
const LOCK_PATH = path.join(process.cwd(), "catalog-sync.lock");
const VERCEL_INVALIDATE_URL =
  "https://api.vercel.com/v1/edge-cache/invalidate-by-tags?projectIdOrName=prj_qaczLSOtZsp156aOYHZ8ULy4uv2P&teamId=team_Os99QO6BurA8ahyo9Fevqp7L";

const DB_ATTEMPTS = 3;
// ~3.5s/request (~17 req/min, ~1,020 req/hr) stays below FCMHub's rolling ~1,200 req/hr cap.
const BASE_INTERVAL_MS = 3_500;
const EXTRA_SKIP_PROGRAM_IDS = new Set([
  // 2025 season (declined as PROGRAM_PROGRAM_MLS25 in sync-programs.ts).
  "PROGRAM_MLS25",
]);

const VN_EXCLUSIVE_PRIORITY = new Set([
  "PROGRAM_VJ26",
  "PROGRAM_LNYV26",
  "PROGRAM_V_ALLSTAR",
]);

type CheckpointState = {
  completedSlugs: string[];
  /** Last completed page number for an in-progress large program. */
  inProgress?: {
    slug: string;
    lastCompletedPage: number;
  };
  totals: {
    pagesFetched: number;
    inserted: number;
    updated: number;
    unchanged: number;
    skippedDeclined: number;
    uploaded: number;
    uploadFailures: number;
  };
  failedSlugs: string[];
  startedAt: number;
  updatedAt: number;
};

type ProgramWorkItem = {
  programId: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  sortOrder: number;
  totalInDb: number;
  syncedInDb: number;
  priorityTier: number;
};

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = (error as { cause?: unknown }).cause;
  return cause instanceof Error
    ? `${error.message} (${cause.message})`
    : error.message;
}

async function withDbRetry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= DB_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      last = error;
      console.error(`${label} DB attempt ${attempt}/${DB_ATTEMPTS} failed: ${describeError(error)}`);
      if (attempt < DB_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 10_000 * attempt));
      }
    }
  }
  throw last;
}

async function acquireCatalogLock(): Promise<void> {
  while (true) {
    try {
      await mkdir(LOCK_PATH);
      return;
    } catch {
      try {
        const info = await stat(LOCK_PATH);
        const ageMin = (Date.now() - info.mtimeMs) / 60_000;
        if (ageMin > 240) {
          console.log(`Removing stale lock (age=${Math.round(ageMin)}m)`);
          await rm(LOCK_PATH, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }
      console.log("Waiting 30s for existing catalog-sync.lock to release...");
      await new Promise((resolve) => setTimeout(resolve, 30_000));
    }
  }
}

async function releaseCatalogLock(): Promise<void> {
  await rm(LOCK_PATH, { recursive: true, force: true }).catch(() => undefined);
}

async function uploadPlayersAssets(
  playerIds: readonly string[],
  bucket: string,
  replacePlayerArt: boolean,
): Promise<{ uploaded: number; requiredFailed: number }> {
  if (playerIds.length === 0) {
    return { uploaded: 0, requiredFailed: 0 };
  }
  const db = getPostgresDb();
  const rows = await db
    .select({
      playerId: playerAssets.playerId,
      kind: playerAssets.kind,
      upstreamUrl: playerAssets.upstreamUrl,
      fetchedAt: playerAssets.fetchedAt,
    })
    .from(playerAssets)
    .where(inArray(playerAssets.playerId, [...playerIds]));

  const candidates: CatalogUploadCandidate[] = rows.map((row) => ({
    ...row,
    required: true,
    replace:
      replacePlayerArt &&
      (isPlayerCardImageKind(row.kind) || isPlayerLoopImageKind(row.kind)),
  }));
  const jobs = planCatalogUploads(candidates);
  if (jobs.length === 0) {
    return { uploaded: 0, requiredFailed: 0 };
  }
  const images = await uploadCatalogObjects(createS3Client(), bucket, jobs);
  return { uploaded: images.uploaded, requiredFailed: images.requiredFailed };
}

async function ensureProgramLogoUploaded(
  programId: string,
  upstreamLogoUrl: string | null,
  bucket: string,
): Promise<void> {
  const slug = programLogoSlug(programId);
  if (!slug) return;
  const key = `program-logos/${slug}.png`;
  const client = createS3Client();
  try {
    if (await objectExists(client, bucket, key)) return;
    const committed = await readFile(
      path.join(process.cwd(), "public", key),
    ).catch(() => undefined);
    const url = upstreamLogoUrl ?? programLogoUpstreamUrl(slug);
    const image = committed
      ? { bytes: committed, contentType: "image/png" }
      : await fetchAllowlistedImage(url);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: image.bytes,
        ContentType: image.contentType || "image/png",
        CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
      }),
    );
    console.log(`uploaded ${key}`);
  } catch (error) {
    console.warn(`program logo warning ${key}: ${describeError(error)}`);
  }
}

async function invalidateVercelPlayerListCache(): Promise<void> {
  const token = process.env.VERCEL_TOKEN?.trim();
  if (!token) {
    console.log("VERCEL_TOKEN not set; skipping Vercel cache invalidation");
    return;
  }
  try {
    const res = await fetch(VERCEL_INVALIDATE_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ tags: ["player-list"] }),
    });
    if (!res.ok) {
      console.warn(`Vercel cache invalidate returned HTTP ${res.status}`);
      return;
    }
    console.log("Vercel cache invalidated (tag=player-list)");
  } catch (error) {
    console.warn(`Vercel cache invalidate warning: ${describeError(error)}`);
  }
}

async function loadCheckpoint(reset: boolean, startedAt: number): Promise<CheckpointState> {
  if (reset) {
    await unlink(CHECKPOINT_PATH).catch(() => undefined);
  }
  try {
    const raw = await readFile(CHECKPOINT_PATH, "utf8");
    const parsed = JSON.parse(raw) as CheckpointState;
    if (parsed && Array.isArray(parsed.completedSlugs)) {
      return parsed;
    }
  } catch {
    // Fresh start.
  }
  return {
    completedSlugs: [],
    totals: {
      pagesFetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      skippedDeclined: 0,
      uploaded: 0,
      uploadFailures: 0,
    },
    failedSlugs: [],
    startedAt,
    updatedAt: startedAt,
  };
}

async function saveCheckpoint(state: CheckpointState): Promise<void> {
  state.updatedAt = Date.now();
  await writeFile(CHECKPOINT_PATH, JSON.stringify(state, null, 2), "utf8");
}

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is required");
  }
  const reset = process.argv.includes("--reset");
  const startedAt = Date.now();
  const bucket = catalogBucket();

  console.log(
    `===== ${new Date(startedAt).toISOString()} sync-remaining-fcmhub-programs start reset=${reset} bucket=${bucket} =====`,
  );

  await acquireCatalogLock();
  try {
    const db = getPostgresDb();
    await ensurePlayerColorColumns(db);
    await ensurePlayerSearchIndex(db);
    await ensurePlayerListIndexes(db);
    await ensureVnProtectionAndAuditSchema(db);

    const catalog = getPlayerCatalog();
    const manuallyEditedIds = await loadManuallyEditedPlayerIds(db);
    const skillTreeTemplates: SkillTreeTemplates = new Map();

    // Load all player IDs already backed by FCMHub card art.
    const fcmCardRows = await db.execute<{ player_id: string }>(sql`
      SELECT DISTINCT player_id
      FROM player_assets
      WHERE kind = 'card'
        AND upstream_url LIKE 'https://vn.fcmhub.com/%'
    `);
    const alreadyFcmhubIds = new Set(fcmCardRows.rows.map((r) => r.player_id));

    // Load current sync coverage per effective program.
    const covRows = await db.execute<{
      prog: string;
      total: number;
      synced: number;
    }>(sql`
      WITH fcm_cards AS (
        SELECT DISTINCT player_id
        FROM player_assets
        WHERE kind = 'card'
          AND upstream_url LIKE 'https://vn.fcmhub.com/%'
      )
      SELECT
        COALESCE(p.event_program_id, p.program_id, '') AS prog,
        COUNT(*)::int AS total,
        COUNT(fc.player_id)::int AS synced
      FROM players p
      LEFT JOIN fcm_cards fc ON fc.player_id = p.id
      WHERE p.archived_at IS NULL
      GROUP BY 1
    `);
    const covByProg = new Map(
      covRows.rows.map((r) => [r.prog, { total: r.total, synced: r.synced }]),
    );

    const storedPrograms = await db
      .select({
        programId: fcmhubPrograms.programId,
        slug: fcmhubPrograms.slug,
        name: fcmhubPrograms.name,
        logoUrl: fcmhubPrograms.logoUrl,
        sortOrder: fcmhubPrograms.sortOrder,
      })
      .from(fcmhubPrograms)
      .orderBy(asc(fcmhubPrograms.sortOrder));

    // Build prioritized work queue of unfinished non-declined programs.
    const workItems: ProgramWorkItem[] = [];
    for (const prog of storedPrograms) {
      if (
        isDeclinedSyncProgram(prog.programId) ||
        EXTRA_SKIP_PROGRAM_IDS.has(prog.programId)
      ) {
        continue;
      }
      const cov = covByProg.get(prog.programId) ?? { total: 0, synced: 0 };
      const isCross = isCrossEventProgram(prog.programId);

      // Skip non-cross programs that are already 100% synced and have cards.
      if (!isCross && cov.total > 0 && cov.synced >= cov.total) {
        continue;
      }

      let priorityTier: number;
      if (VN_EXCLUSIVE_PRIORITY.has(prog.programId)) {
        priorityTier = 1; // Missing VN-exclusive events first
      } else if (!isCross && cov.synced === 0) {
        priorityTier = 2; // 0%-synced active events
      } else if (!isCross && prog.programId !== "PROGRAM_TWG26" && cov.synced / Math.max(1, cov.total) < 0.8) {
        priorityTier = 3; // Partially-synced events (<80%)
      } else if (prog.programId === "PROGRAM_TWG26") {
        priorityTier = 4; // TWG26 (~171 pages)
      } else if (!isCross) {
        priorityTier = 5; // Nearly-complete events (85-99%) to catch leftovers
      } else {
        priorityTier = 6; // Cross-event pools (HOFS, HEROS8, ICONS)
      }

      workItems.push({
        programId: prog.programId,
        slug: prog.slug,
        name: prog.name,
        logoUrl: prog.logoUrl,
        sortOrder: prog.sortOrder,
        totalInDb: cov.total,
        syncedInDb: cov.synced,
        priorityTier,
      });
    }

    // Sort by priorityTier ascending, then newest (sortOrder ascending) within each tier.
    // For cross-event pools (tier 6), put HOFS (smallest) -> HEROS8 -> ICONS.
    workItems.sort((a, b) => {
      if (a.priorityTier !== b.priorityTier) {
        return a.priorityTier - b.priorityTier;
      }
      if (a.priorityTier === 6) {
        return b.sortOrder - a.sortOrder; // HOFS(2) -> HEROS8(1) -> ICONS(0)
      }
      return a.sortOrder - b.sortOrder;
    });

    const checkpoint = await loadCheckpoint(reset, startedAt);
    const completedSet = new Set(checkpoint.completedSlugs);
    checkpoint.failedSlugs = [];

    console.log(
      `Loaded alreadyFcmhub=${alreadyFcmhubIds.size} manualLocked=${manuallyEditedIds.size} queueTotal=${workItems.length} alreadyCompleted=${completedSet.size}`,
    );
    console.log(
      `Queue order: ${workItems
        .filter((w) => !completedSet.has(w.slug))
        .map((w) => `${w.slug}(${w.syncedInDb}/${w.totalInDb})`)
        .join(", ")}`,
    );

    const fcmhub = new FcmhubClient({
      minIntervalMs: BASE_INTERVAL_MS,
      timeoutMs: 20_000,
      maxAttempts: 10,
    });

    let programsCompletedSinceInvalidate = 0;

    for (const item of workItems) {
      if (completedSet.has(item.slug)) {
        continue;
      }

      const resumeFromPage =
        checkpoint.inProgress?.slug === item.slug
          ? checkpoint.inProgress.lastCompletedPage + 1
          : 1;

      console.log(
        `--- [tier ${item.priorityTier}] start ${item.slug} (${item.programId} "${item.name}") db=${item.syncedInDb}/${item.totalInDb} resumePage=${resumeFromPage} ---`,
      );

      await ensureProgramLogoUploaded(item.programId, item.logoUrl, bucket);

      let progInserted = 0;
      let progUpdated = 0;
      let progUnchanged = 0;
      let progSkippedDeclined = 0;
      let totalPages = resumeFromPage;
      let failed = false;
      let consecutiveAllDeclinedPages = 0;

      for (let page = resumeFromPage; page <= totalPages; page += 1) {
        try {
          const parsed = await fcmhub.listProgramCardsPage(
            item.slug,
            page,
            Date.now(),
          );
          checkpoint.totals.pagesFetched += 1;
          totalPages = Math.max(totalPages, parsed.totalPages);

          if (parsed.cards.length === 0) {
            break;
          }

          // Split cards: force-update any card NOT yet backed by FCMHub assets so
          // legacy RenderZ rows with identical OVR still migrate to FCMHub art & data.
          const needForce = parsed.cards.filter(
            (c) => !alreadyFcmhubIds.has(c.player.id),
          );
          const alreadyBacked = parsed.cards.filter((c) =>
            alreadyFcmhubIds.has(c.player.id),
          );

          const uploadIdsNew = new Set<string>();
          const uploadIdsReplace = new Set<string>();
          let pageDeclined = 0;

          if (needForce.length > 0) {
            const batch = await withDbRetry(
              `upsert(force) ${item.slug} p${page}`,
              () =>
                upsertFcmhubCardBatch(db, catalog, needForce, {
                  manuallyEditedIds,
                  skillTreeTemplates,
                  forceUpdateExisting: true,
                }),
            );
            progInserted += batch.inserted;
            progUpdated += batch.updated;
            progUnchanged += batch.unchanged;
            progSkippedDeclined += batch.skippedDeclined;
            pageDeclined += batch.skippedDeclined;
            for (const id of batch.upsertedIds) alreadyFcmhubIds.add(id);
            for (const id of batch.insertedIds) uploadIdsNew.add(id);
            for (const id of batch.replacedArtIds) uploadIdsReplace.add(id);
            // Also upload FCMHub art for newly migrated RenderZ cards so R2 matches DB.
            for (const id of batch.upsertedIds) {
              if (!uploadIdsNew.has(id)) uploadIdsReplace.add(id);
            }
          }

          if (alreadyBacked.length > 0) {
            const batch = await withDbRetry(
              `upsert(diff) ${item.slug} p${page}`,
              () =>
                upsertFcmhubCardBatch(db, catalog, alreadyBacked, {
                  manuallyEditedIds,
                  skillTreeTemplates,
                  forceUpdateExisting: false,
                }),
            );
            progInserted += batch.inserted;
            progUpdated += batch.updated;
            progUnchanged += batch.unchanged;
            progSkippedDeclined += batch.skippedDeclined;
            pageDeclined += batch.skippedDeclined;
            for (const id of batch.insertedIds) uploadIdsNew.add(id);
            for (const id of batch.replacedArtIds) uploadIdsReplace.add(id);
          }

          if (uploadIdsNew.size > 0) {
            const up = await uploadPlayersAssets([...uploadIdsNew], bucket, false);
            checkpoint.totals.uploaded += up.uploaded;
            checkpoint.totals.uploadFailures += up.requiredFailed;
          }
          if (uploadIdsReplace.size > 0) {
            const up = await uploadPlayersAssets(
              [...uploadIdsReplace],
              bucket,
              true,
            );
            checkpoint.totals.uploaded += up.uploaded;
            checkpoint.totals.uploadFailures += up.requiredFailed;
          }

          // Cross-event pools (`icons`, `heros8`) are sorted highest-OVR first;
          // older 2024/2025 declined icons live at the tail. Stop early only if
          // 5 consecutive pages are 100% declined.
          if (isCrossEventProgram(item.programId) && pageDeclined === parsed.cards.length) {
            consecutiveAllDeclinedPages += 1;
            if (consecutiveAllDeclinedPages >= 5) {
              console.log(
                `${item.slug} hit 5 consecutive all-declined pages at p=${page}/${totalPages}; stopping early`,
              );
              break;
            }
          } else {
            consecutiveAllDeclinedPages = 0;
          }

          checkpoint.inProgress = { slug: item.slug, lastCompletedPage: page };
          if (page % 10 === 0 || page === totalPages) {
            console.log(
              `${item.slug} p=${page}/${totalPages} +ins=${progInserted} +upd=${progUpdated} unch=${progUnchanged} decl=${progSkippedDeclined} totalPagesFetched=${checkpoint.totals.pagesFetched}`,
            );
            await saveCheckpoint(checkpoint);
          }
        } catch (error) {
          console.error(
            `${item.slug} p=${page}/${totalPages} FAILED: ${describeError(error)}`,
          );
          failed = true;
          checkpoint.failedSlugs.push(`${item.slug}:p${page}`);
          await saveCheckpoint(checkpoint);
          break;
        }
      }

      checkpoint.totals.inserted += progInserted;
      checkpoint.totals.updated += progUpdated;
      checkpoint.totals.unchanged += progUnchanged;
      checkpoint.totals.skippedDeclined += progSkippedDeclined;

      if (!failed) {
        completedSet.add(item.slug);
        checkpoint.completedSlugs = [...completedSet];
        checkpoint.inProgress = undefined;
        await saveCheckpoint(checkpoint);
        programsCompletedSinceInvalidate += 1;
        console.log(
          `--- DONE ${item.slug} (${completedSet.size}/${workItems.length}) ins=${progInserted} upd=${progUpdated} unch=${progUnchanged} decl=${progSkippedDeclined} ---`,
        );

        // Refresh Vercel player-list cache every 5 completed programs so users
        // see new seasons immediately without waiting for the entire job.
        if (programsCompletedSinceInvalidate >= 5) {
          await invalidateVercelPlayerListCache();
          programsCompletedSinceInvalidate = 0;
        }
      }
    }

    try {
      const linked = await backfillMissingEventProgramIds(db);
      if (linked > 0) {
        console.log(`Backfilled event_program_id for ${linked} cross-event cards`);
      }
    } catch (error) {
      console.warn(`event_program_id backfill warning: ${describeError(error)}`);
    }

    await invalidateVercelPlayerListCache();

    const durationSec = Math.round((Date.now() - startedAt) / 1000);
    console.log(
      `===== ${new Date().toISOString()} sync-remaining-fcmhub-programs finished completed=${completedSet.size}/${workItems.length} failed=${checkpoint.failedSlugs.length} pages=${checkpoint.totals.pagesFetched} ins=${checkpoint.totals.inserted} upd=${checkpoint.totals.updated} uploaded=${checkpoint.totals.uploaded} duration=${durationSec}s =====`,
    );

    if (checkpoint.failedSlugs.length === 0 && completedSet.size >= workItems.length) {
      await unlink(CHECKPOINT_PATH).catch(() => undefined);
    } else if (checkpoint.failedSlugs.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await releaseCatalogLock();
  }
}

main().catch((error) => {
  console.error("sync-remaining fatal:", describeError(error));
  process.exitCode = 1;
});
