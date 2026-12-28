/**
 * Keep the Postgres catalog aligned with FC Mobile VN (vn.fcmhub.com as primary
 * source for VN OVR, VN stats, VN-exclusive events, Star Signings prices, card
 * art, and drafts), then upload missing art & program logos to R2
 * and run a lightweight secondary RenderZ pass for animated LOOP sprites &
 * missing Skill Trees.
 *
 *   npx tsx --env-file=.env.local scripts/scheduled-catalog-sync.ts
 *
 * Order:
 *   1. Sync draft pools (`vn.fcmhub.com/drafts`).
 *   2. Discover programs from `vn.fcmhub.com/programs` (newest first, including
 *      VN-exclusive events like VTF26 / VJ26 / LNYV26 / V_ALLSTAR) and upload
 *      missing program logos to R2.
 *   3. Page newest cards from `vn.fcmhub.com/players?sort=latest` (24 cards/req)
 *      and upsert native VN OVR, stats, traits, playstyles, prices, and art.
 *   4. Page new & active event programs from `vn.fcmhub.com/programs/<slug>`
 *      (including cross-event Icon/Hero/Classic cards with explicit `event_program_id`).
 *   5. Ensure every card referenced by live/upcoming drafts exists in `players`.
 *   6. Secondary RenderZ pass (non-fatal): fill ONLY animated `loop-f*` sprite
 *      sheets, missing `skills` trees, `skill-*` icons, and `relatedCardIds`
 *      without ever overwriting FCMHub VN OVR or stats.
 *   7. Backfill any remaining `event_program_id` links and reconcile draft
 *      `program_id` rows.
 *
 * CATALOG_SYNC_MODE=head runs a fast pass (latest pages + newest/active programs
 * + drafts + capped RenderZ LOOP/skill check).
 * CATALOG_SYNC_MODE=full runs a deeper pass across kept programs + 3-day R2 heal.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { isPostgresConfigured } from "../src/db/database-config";
import { saveFcmhubPrograms } from "../src/db/fcmhub-programs-table";
import { ensurePlayerColorColumns } from "../src/db/player-columns";
import { ensurePlayerListIndexes } from "../src/db/player-list-indexes";
import { ensurePlayerSearchIndex } from "../src/db/player-search";
import { getPostgresDb } from "../src/db/postgres";
import { ingestJobs, playerAssets, players } from "../src/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "../src/db/vn-lock-guard";
import { enqueueBaseCardDiscoveries } from "../src/lib/catalog/base-cards";
import { backfillMissingEventProgramIds } from "../src/lib/catalog/event-program-resolver";
import {
  planCatalogUploads,
  type CatalogUploadCandidate,
} from "../src/lib/catalog/object-keys";
import {
  catalogProgramLogoSlugs,
  isCrossEventProgram,
  programLogoSlug,
  programLogoUpstreamUrl,
} from "../src/lib/catalog/programs";
import type { IngestJobKind } from "../src/lib/catalog/repository";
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
import {
  readStoredDraftConfigs,
  reconcileStoredDraftProgramIds,
  syncDraftsFromFcmhub,
} from "../src/lib/draft/sync";
import { runIngestBatch } from "../src/lib/ingest/runner";
import { FcmhubClient } from "../src/lib/providers/fcmhub/client";
import {
  fcmhubProgramSlugToId,
  type FcmhubProgramTile,
} from "../src/lib/providers/fcmhub/player-parser";
import {
  enrichRecentCardsLoopAndSkillsFromRenderz,
  loadManuallyEditedPlayerIds,
  upsertFcmhubCardBatch,
  type SkillTreeTemplates,
} from "../src/lib/providers/fcmhub/sync-players";
import { fetchAllowlistedImage } from "../src/lib/providers/renderz/image-proxy";
import { getRenderzSource } from "../src/lib/providers/renderz/renderz-source";

const DB_ATTEMPTS = 3;
const DEFAULT_SYNC_BUDGET_MS = 165 * 60 * 1000;
const IMAGE_HEAL_MS = 3 * 24 * 60 * 60 * 1000;
const PROGRAM_LOGO_LIMIT = 30;
const HEAD_LATEST_MAX_PAGES = 12;
const FULL_LATEST_MAX_PAGES = 25;
const HEAD_PROGRAM_PAGES_CAP = 12;
const FULL_PROGRAM_PAGES_CAP = 50;
const CROSS_EVENT_HEAD_PAGES_CAP = 5;
const CROSS_EVENT_FULL_PAGES_CAP = 15;
const HEAD_RENDERZ_ENRICH_LIMIT = 160;
const FULL_RENDERZ_ENRICH_LIMIT = 300;

function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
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
      console.error(`${label} attempt ${attempt} failed ${describeError(error)}`);
      if (attempt === DB_ATTEMPTS) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20_000));
    }
  }
  throw last;
}

type AssetRow = {
  playerId: string;
  kind: string;
  upstreamUrl: string;
  fetchedAt: number;
};

function syncDeadline(startedAt: number): number {
  const raw = Number(process.env.CATALOG_SYNC_BUDGET_MS);
  const budget = Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_SYNC_BUDGET_MS;
  return startedAt + budget;
}

async function clearOpenJobs(kind: IngestJobKind): Promise<number> {
  const db = getPostgresDb();
  const cleared = await db
    .delete(ingestJobs)
    .where(
      and(
        eq(ingestJobs.kind, kind),
        inArray(ingestJobs.status, ["pending", "in_progress"]),
      ),
    );
  return cleared.rowCount ?? 0;
}

function programLogoSlugsToUpload(
  programIds: readonly string[],
  includeCatalogSlugs = true,
): string[] {
  const slugs = new Set<string>();
  for (const id of programIds) {
    const slug = programLogoSlug(id);
    if (slug) {
      slugs.add(slug);
    }
  }
  if (includeCatalogSlugs) {
    for (const slug of catalogProgramLogoSlugs()) {
      slugs.add(slug);
    }
  }
  return [...slugs];
}

async function uploadMissingProgramLogos(
  programIds: readonly string[],
  upstreamLogoUrls: ReadonlyMap<string, string>,
  bucket: string,
  includeCatalogSlugs = true,
): Promise<void> {
  const slugs = programLogoSlugsToUpload(programIds, includeCatalogSlugs);
  if (slugs.length === 0) {
    return;
  }
  const client = createS3Client();
  let uploaded = 0;
  for (const slug of slugs) {
    if (uploaded >= PROGRAM_LOGO_LIMIT) {
      break;
    }
    const key = `program-logos/${slug}.png`;
    try {
      if (await objectExists(client, bucket, key)) {
        continue;
      }
      const committed = await readFile(
        path.join(process.cwd(), "public", key),
      ).catch(() => undefined);
      const upstreamUrl =
        upstreamLogoUrls.get(slug) ?? programLogoUpstreamUrl(slug);
      const image = committed
        ? { bytes: committed, contentType: "image/png" }
        : await fetchAllowlistedImage(upstreamUrl);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: image.bytes,
          ContentType: image.contentType || "image/png",
          CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
        }),
      );
      uploaded += 1;
      console.log(`uploaded ${key}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`program logo failed ${key} ${message}`);
    }
  }
}

async function loadUploadCandidatesForPlayers(
  playerIds: readonly string[],
  replacePlayerArt: boolean,
): Promise<CatalogUploadCandidate[]> {
  if (playerIds.length === 0) {
    return [];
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

  return rows.map((row) => ({
    ...row,
    required: true,
    replace:
      replacePlayerArt &&
      (isPlayerCardImageKind(row.kind) || isPlayerLoopImageKind(row.kind)),
  }));
}

async function loadUploadCandidates(
  startedAt: number,
  replacePlayerArt: boolean,
  includeSharedIcons = true,
): Promise<CatalogUploadCandidate[]> {
  const db = getPostgresDb();
  const fresh = await db
    .select({
      playerId: playerAssets.playerId,
      kind: playerAssets.kind,
      upstreamUrl: playerAssets.upstreamUrl,
      fetchedAt: playerAssets.fetchedAt,
    })
    .from(playerAssets)
    .innerJoin(players, eq(players.id, playerAssets.playerId))
    .where(gte(players.fetchedAt, startedAt));

  const icons = includeSharedIcons
    ? await db.execute<AssetRow>(sql`
        SELECT DISTINCT ON (kind)
          player_id AS "playerId",
          kind,
          upstream_url AS "upstreamUrl",
          fetched_at AS "fetchedAt"
        FROM player_assets
        WHERE kind LIKE 'playstyle%'
           OR kind LIKE 'trait%'
           OR kind LIKE 'skill%'
           OR kind IN ('untradeable', 'star-shard', 'rank-1', 'rank-2', 'rank-3', 'rank-4', 'rank-5', 'rank-6')
        ORDER BY kind, fetched_at DESC
      `)
    : { rows: [] as AssetRow[] };

  return [
    ...fresh.map((row) => ({
      ...row,
      required: true,
      replace:
        replacePlayerArt &&
        (isPlayerCardImageKind(row.kind) || isPlayerLoopImageKind(row.kind)),
    })),
    ...icons.rows.map((row) => ({
      playerId: row.playerId,
      kind: row.kind,
      upstreamUrl: row.upstreamUrl,
      fetchedAt: Number(row.fetchedAt),
      required: false,
    })),
  ];
}

async function uploadPlayersAssets(
  playerIds: readonly string[],
  bucket: string,
  replacePlayerArt = false,
): Promise<{ uploaded: number; requiredFailed: number }> {
  const candidates = await loadUploadCandidatesForPlayers(
    playerIds,
    replacePlayerArt,
  );
  const jobs = planCatalogUploads(candidates);
  if (jobs.length === 0) {
    return { uploaded: 0, requiredFailed: 0 };
  }
  console.log(`upload players=${playerIds.length} objects=${jobs.length}`);
  const images = await uploadCatalogObjects(createS3Client(), bucket, jobs);
  return { uploaded: images.uploaded, requiredFailed: images.requiredFailed };
}

async function uploadFetchedSince(
  since: number,
  bucket: string,
  replacePlayerArt = false,
  includeSharedIcons = false,
): Promise<{ uploaded: number; requiredFailed: number }> {
  const candidates = await loadUploadCandidates(
    since,
    replacePlayerArt,
    includeSharedIcons,
  );
  const jobs = planCatalogUploads(candidates);
  console.log(`upload candidates=${candidates.length} objects=${jobs.length}`);
  if (jobs.length === 0) {
    return { uploaded: 0, requiredFailed: 0 };
  }
  const images = await uploadCatalogObjects(createS3Client(), bucket, jobs);
  return { uploaded: images.uploaded, requiredFailed: images.requiredFailed };
}

async function syncLatestFromFcmhub(
  fcmhub: FcmhubClient,
  deadline: number,
  headOnly: boolean,
  manuallyEditedIds: ReadonlySet<string>,
  skillTreeTemplates: SkillTreeTemplates,
  uploadPlayerIds: (ids: readonly string[], replacePlayerArt?: boolean) => Promise<void>,
): Promise<{ inserted: number; updated: number; upsertedIds: string[] }> {
  const db = getPostgresDb();
  const catalog = getPlayerCatalog();
  const maxPages = headOnly ? HEAD_LATEST_MAX_PAGES : FULL_LATEST_MAX_PAGES;
  let inserted = 0;
  let updated = 0;
  const upsertedIds: string[] = [];
  let consecutiveUnchangedPages = 0;

  for (let page = 1; page <= maxPages; page += 1) {
    if (Date.now() >= deadline) break;
    const sliceStart = Date.now();
    const parsed = await fcmhub.listLatestPlayersPage(page, sliceStart);
    if (parsed.cards.length === 0) break;

    const batch = await withDbRetry(`fcmhub latest page ${page}`, () =>
      upsertFcmhubCardBatch(db, catalog, parsed.cards, {
        manuallyEditedIds,
        skillTreeTemplates,
      }),
    );
    inserted += batch.inserted;
    updated += batch.updated;
    upsertedIds.push(...batch.upsertedIds);

    console.log(
      `fcmhub latest page=${page}/${parsed.totalPages} cards=${parsed.cards.length} inserted=${batch.inserted} updated=${batch.updated} unchanged=${batch.unchanged}`,
    );

    if (batch.insertedIds.length > 0) {
      await uploadPlayerIds(batch.insertedIds, false);
    }
    if (batch.replacedArtIds.length > 0) {
      await uploadPlayerIds(batch.replacedArtIds, true);
    }
    if (batch.inserted + batch.updated > 0) {
      consecutiveUnchangedPages = 0;
    } else {
      consecutiveUnchangedPages += 1;
      if (headOnly && consecutiveUnchangedPages >= 2) {
        break;
      }
    }
  }

  return { inserted, updated, upsertedIds };
}

async function syncProgramsFromFcmhub(
  fcmhub: FcmhubClient,
  tiles: readonly FcmhubProgramTile[],
  deadline: number,
  headOnly: boolean,
  manuallyEditedIds: ReadonlySet<string>,
  skillTreeTemplates: SkillTreeTemplates,
  uploadPlayerIds: (ids: readonly string[], replacePlayerArt?: boolean) => Promise<void>,
  logoUrlsBySlug: Map<string, string>,
): Promise<{ inserted: number; updated: number; upsertedIds: string[] }> {
  const db = getPostgresDb();
  const catalog = getPlayerCatalog();

  // Build ordered program slug list: newest tiles first (plus VN-exclusive programs
  // from programs.xml sitemap in full mode).
  const targetSlugs: string[] = [];
  const seenSlugs = new Set<string>();
  const pushSlug = (slug: string) => {
    const clean = slug.trim().toLowerCase();
    if (!clean || seenSlugs.has(clean)) return;
    const programId = fcmhubProgramSlugToId(clean);
    if (!programId || isDeclinedSyncProgram(programId)) return;
    seenSlugs.add(clean);
    targetSlugs.push(clean);
  };

  // Prioritize newest non-cross-event programs before cross-event pools (icons/heros8/hofs).
  const eventTiles = tiles.filter((t) => !isCrossEventProgram(t.programId));
  const crossTiles = tiles.filter((t) => isCrossEventProgram(t.programId));

  const selectedEventTiles = headOnly ? eventTiles.slice(0, 8) : eventTiles;
  for (const tile of selectedEventTiles) {
    pushSlug(tile.slug);
  }
  for (const tile of crossTiles) {
    pushSlug(tile.slug);
  }

  if (!headOnly) {
    try {
      const sitemapSlugs = await fcmhub.listProgramSlugsFromSitemap();
      for (const slug of sitemapSlugs) {
        const pid = fcmhubProgramSlugToId(slug);
        if (pid && isDeclinedSyncProgram(pid)) {
          // programs.xml is ordered newest-first; keep checking in case VN-exclusive
          // events sit mixed among recent seasons, skipping declined ones.
          continue;
        }
        pushSlug(slug);
      }
    } catch (error) {
      console.warn(`fcmhub programs sitemap warning: ${describeError(error)}`);
    }
  }

  console.log(
    `fcmhub programs selected=${targetSlugs.length} headOnly=${headOnly}`,
  );

  let inserted = 0;
  let updated = 0;
  const upsertedIds: string[] = [];

  for (const slug of targetSlugs) {
    if (Date.now() >= deadline) break;
    const programId = fcmhubProgramSlugToId(slug);
    const isCross = isCrossEventProgram(programId);
    const maxPages = isCross
      ? headOnly
        ? CROSS_EVENT_HEAD_PAGES_CAP
        : CROSS_EVENT_FULL_PAGES_CAP
      : headOnly
        ? HEAD_PROGRAM_PAGES_CAP
        : FULL_PROGRAM_PAGES_CAP;

    let progInserted = 0;
    let progUpdated = 0;
    let unchangedStreak = 0;

    try {
      let totalPages = 1;
      for (let page = 1; page <= totalPages && page <= maxPages; page += 1) {
        if (Date.now() >= deadline) break;
        const sliceStart = Date.now();
        const parsed = await fcmhub.listProgramCardsPage(slug, page, sliceStart);
        totalPages = Math.max(totalPages, parsed.totalPages);

        if (parsed.programDetail?.logoUrl) {
          const logoSlug = programLogoSlug(parsed.programDetail.programId);
          if (logoSlug && !logoUrlsBySlug.has(logoSlug)) {
            logoUrlsBySlug.set(logoSlug, parsed.programDetail.logoUrl);
          }
        }

        if (parsed.cards.length === 0) break;

        const batch = await withDbRetry(`fcmhub program ${slug} p${page}`, () =>
          upsertFcmhubCardBatch(db, catalog, parsed.cards, {
            manuallyEditedIds,
            skillTreeTemplates,
          }),
        );
        progInserted += batch.inserted;
        progUpdated += batch.updated;
        upsertedIds.push(...batch.upsertedIds);

        if (batch.insertedIds.length > 0) {
          await uploadPlayerIds(batch.insertedIds, false);
        }
        if (batch.replacedArtIds.length > 0) {
          await uploadPlayerIds(batch.replacedArtIds, true);
        }
        if (batch.inserted + batch.updated > 0) {
          unchangedStreak = 0;
        } else {
          unchangedStreak += 1;
          // For huge cross-event pools (Icons 2,200+ cards), stop once we hit
          // consecutive pages already synced.
          if (isCross && unchangedStreak >= 2) {
            break;
          }
        }
      }
      inserted += progInserted;
      updated += progUpdated;
      console.log(
        `fcmhub program ${slug} (${programId}) pages<=${Math.min(totalPages, maxPages)} inserted=${progInserted} updated=${progUpdated}`,
      );
    } catch (error) {
      console.warn(`fcmhub program ${slug} warning: ${describeError(error)}`);
    }
  }

  return { inserted, updated, upsertedIds };
}

/**
 * Fallback safety net: if any card referenced by live/upcoming drafts is still
 * missing from `players` after FCMHub passes, fetch it via RenderZ.
 */
async function discoverMissingDraftPlayersViaRenderz(
  startedAt: number,
  deadline: number,
  playerIds: readonly string[],
  afterSlice: (since: number) => Promise<void>,
): Promise<{ succeeded: number; failed: number }> {
  if (playerIds.length === 0 || Date.now() >= deadline) {
    return { succeeded: 0, failed: 0 };
  }
  const db = getPostgresDb();
  const existingRows = await db
    .select({ id: players.id })
    .from(players)
    .where(inArray(players.id, [...playerIds]));
  const existing = new Set(existingRows.map((row) => row.id));
  const missing = playerIds
    .filter((id) => !existing.has(id))
    .map((id) => ({ id, slug: "" }));
  console.log(
    `draft players referenced=${playerIds.length} missing=${missing.length}`,
  );
  if (missing.length === 0) {
    return { succeeded: 0, failed: 0 };
  }

  const catalog = getPlayerCatalog();
  const source = getRenderzSource();
  await enqueueBaseCardDiscoveries(catalog, missing, startedAt);
  let succeeded = 0;
  let failed = 0;
  const sliceStart = Date.now();
  while (Date.now() < deadline) {
    const batch = await runIngestBatch(catalog, source, {
      limit: 1,
      kind: "discovery",
      onProgress: (message) => console.log(message),
    });
    if (batch.processed === 0) break;
    succeeded += batch.succeeded;
    failed += batch.failed;
  }
  if (succeeded > 0) {
    await afterSlice(sliceStart);
  }
  return { succeeded, failed };
}

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is required");
  }
  const bucket = catalogBucket();
  const startedAt = Date.now();
  const deadline = syncDeadline(startedAt);
  const headOnly = process.env.CATALOG_SYNC_MODE === "head";
  const skipRenderz = process.env.CATALOG_SYNC_SKIP_RENDERZ === "1";

  console.log(
    `catalog sync start source=fcmhub-primary mode=${headOnly ? "head" : "full"} bucket=${bucket} budgetMs=${deadline - startedAt}`,
  );

  const db = getPostgresDb();
  await ensurePlayerColorColumns(db);
  await ensurePlayerSearchIndex(db);
  await ensurePlayerListIndexes(db);
  await ensureVnProtectionAndAuditSchema(db);
  const cleared = await clearOpenJobs("discovery");
  console.log(`clearedPendingDiscovery=${cleared}`);

  const uploadTotals = { uploaded: 0, requiredFailed: 0 };
  const uploadSlice =
    (replacePlayerArt: boolean, includeSharedIcons = false) =>
    async (since: number) => {
      const images = await uploadFetchedSince(
        since,
        bucket,
        replacePlayerArt,
        includeSharedIcons,
      );
      uploadTotals.uploaded += images.uploaded;
      uploadTotals.requiredFailed += images.requiredFailed;
    };
  const uploadPlayerIds = async (
    ids: readonly string[],
    replacePlayerArt = false,
  ) => {
    const images = await uploadPlayersAssets(ids, bucket, replacePlayerArt);
    uploadTotals.uploaded += images.uploaded;
    uploadTotals.requiredFailed += images.requiredFailed;
  };

  // 1. Draft pools from FCMHub VN.
  let draftReferencedPlayerIds: string[] = [];
  try {
    const draftSync = await syncDraftsFromFcmhub({
      force: true,
      ignoreCooldown: true,
    });
    draftReferencedPlayerIds = draftSync.activeAndUpcomingPlayerIds;
    console.log(
      `drafts sync synced=${draftSync.synced} live=${draftSync.liveCount} upcoming=${draftSync.upcomingCount} ended=${draftSync.endedCount} added=${draftSync.added} updated=${draftSync.updated} removedUpcoming=${draftSync.removedUpcoming}` +
        (draftSync.error ? ` error=${draftSync.error}` : ""),
    );
  } catch (error) {
    console.warn(`drafts sync warning: ${describeError(error)}`);
  }

  if (!headOnly) {
    const healed = await uploadFetchedSince(
      startedAt - IMAGE_HEAL_MS,
      bucket,
      false,
      true,
    );
    uploadTotals.uploaded += healed.uploaded;
    uploadTotals.requiredFailed += healed.requiredFailed;
  }

  // 2. Discover programs & logo URLs from FCMHub VN.
  const fcmhub = new FcmhubClient();
  const manuallyEditedIds = await loadManuallyEditedPlayerIds(db);
  const skillTreeTemplates: SkillTreeTemplates = new Map();
  console.log(`protected manual admin players=${manuallyEditedIds.size}`);

  let fcmhubTiles: FcmhubProgramTile[] = [];
  const logoUrlsBySlug = new Map<string, string>();
  try {
    fcmhubTiles = await fcmhub.listPrograms({ maxPages: 10 });
    for (const tile of fcmhubTiles) {
      const slug = programLogoSlug(tile.programId);
      if (slug && tile.logoUrl && !logoUrlsBySlug.has(slug)) {
        logoUrlsBySlug.set(slug, tile.logoUrl);
      }
    }
    const savedPrograms = await saveFcmhubPrograms(db, fcmhubTiles, startedAt);
    console.log(
      `fcmhub programs discovered=${fcmhubTiles.length} saved=${savedPrograms} logos=${logoUrlsBySlug.size}`,
    );
  } catch (error) {
    console.error(`fcmhub programs discovery failed: ${describeError(error)}`);
  }

  // 3. Primary player sync: latest cards from FCMHub VN.
  const latestResult = await syncLatestFromFcmhub(
    fcmhub,
    deadline,
    headOnly,
    manuallyEditedIds,
    skillTreeTemplates,
    uploadPlayerIds,
  );

  // 4. Primary program sync: newest/active & VN-exclusive events from FCMHub VN.
  const programsResult = await syncProgramsFromFcmhub(
    fcmhub,
    fcmhubTiles,
    deadline,
    headOnly,
    manuallyEditedIds,
    skillTreeTemplates,
    uploadPlayerIds,
    logoUrlsBySlug,
  );

  // Upload missing program logos (using FCMHub PNG logos + committed files).
  const logoProgramIds = [
    ...new Set([
      ...fcmhubTiles.map((t) => t.programId),
      ...(await readStoredDraftConfigs()).map((d) => d.programId),
    ]),
  ];
  await uploadMissingProgramLogos(
    logoProgramIds,
    logoUrlsBySlug,
    bucket,
    !headOnly,
  );

  // 5. Fallback check for any missing draft-referenced players.
  let draftFallback = { succeeded: 0, failed: 0 };
  if (!skipRenderz) {
    try {
      draftFallback = await discoverMissingDraftPlayersViaRenderz(
        startedAt,
        deadline,
        draftReferencedPlayerIds,
        uploadSlice(false),
      );
    } catch (error) {
      console.warn(`draft player fallback warning: ${describeError(error)}`);
    }
  }

  // 6. Lightweight secondary RenderZ pass: LOOP animations & missing Skill Trees ONLY.
  const upsertedPriorityIds = [
    ...new Set([...latestResult.upsertedIds, ...programsResult.upsertedIds]),
  ];
  let renderzSecondary = {
    checked: 0,
    enriched: 0,
    loopsAdded: 0,
    skillsAdded: 0,
    skipped404: 0,
    failed: 0,
  };
  if (!skipRenderz && Date.now() < deadline) {
    try {
      renderzSecondary = await enrichRecentCardsLoopAndSkillsFromRenderz(
        db,
        getRenderzSource(),
        {
          startedAt,
          deadline,
          limit: headOnly
            ? HEAD_RENDERZ_ENRICH_LIMIT
            : FULL_RENDERZ_ENRICH_LIMIT,
          priorityIds: upsertedPriorityIds,
          onProgress: (message) => console.log(message),
          afterSlice: uploadSlice(false),
        },
      );
      console.log(
        `renderz secondary done checked=${renderzSecondary.checked} enriched=${renderzSecondary.enriched} loops=${renderzSecondary.loopsAdded} skills=${renderzSecondary.skillsAdded} skipped404=${renderzSecondary.skipped404} failed=${renderzSecondary.failed}`,
      );
    } catch (error) {
      console.warn(`renderz secondary warning (non-fatal): ${describeError(error)}`);
    }
  }

  // 7. Reconcile cross-event Icon/Hero/Classic event_program_id and draft program_id.
  try {
    const linkedEvents = await backfillMissingEventProgramIds(db);
    if (linkedEvents > 0) {
      console.log(`linked event_program_id for ${linkedEvents} cross-event cards`);
    }
    const reconciledDrafts = await reconcileStoredDraftProgramIds();
    if (reconciledDrafts > 0) {
      console.log(`reconciled program_id for ${reconciledDrafts} stored drafts`);
      const storedDrafts = await readStoredDraftConfigs();
      await uploadMissingProgramLogos(
        storedDrafts.map((d) => d.programId),
        logoUrlsBySlug,
        bucket,
        false,
      );
    }
  } catch (error) {
    console.warn(`event_program_id backfill warning: ${describeError(error)}`);
  }

  const totalInserted =
    latestResult.inserted + programsResult.inserted + draftFallback.succeeded;
  const totalUpdated = latestResult.updated + programsResult.updated;
  console.log(
    `catalog sync done inserted=${totalInserted} updated=${totalUpdated} loopsAdded=${renderzSecondary.loopsAdded} skillsAdded=${renderzSecondary.skillsAdded} uploaded=${uploadTotals.uploaded} imageFailures=${uploadTotals.requiredFailed}`,
  );
  if (uploadTotals.requiredFailed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(describeError(error));
  process.exit(1);
});
