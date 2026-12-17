/**
 * Keep the Postgres catalog aligned with RenderZ, then upload card art to R2.
 *
 *   npx tsx scripts/scheduled-catalog-sync.ts
 *
 * Order, so a new event is not stuck behind the base-card backlog or OVR-sorted
 * sitemap streak:
 *   1. Sitemap head (brand-new high-OVR ids, Icons, Heroes).
 *   2. Discover programs from RenderZ /programs (newest first), search every
 *      new and kept program, and upload missing program logos from signed
 *      /programs URLs.
 *   3. Refresh promo cards added in the last 14 days (OVR, price, traits,
 *      playstyles, colors, art). Base gold/silver are not in this slice.
 *   4. Page all RenderZ cards by asset id and re-fetch stored cards whose OVR
 *      or position moved (base re-ratings, older promo upgrades).
 *   5. Missing base gold/silver, 1,500 per run.
 *
 * CATALOG_SYNC_MODE=head runs step 1 + brand-new upstream programs + missing
 * program logos (and skips the 3-day image heal), for frequent checks while
 * RenderZ is publishing a new event.
 *
 * One run stops at CATALOG_SYNC_BUDGET_MS so the next schedule can continue.
 * Requires DATABASE_URL and S3_ENDPOINT + S3_ACCESS_KEY_ID + S3_SECRET_ACCESS_KEY
 * with write access to the R2 bucket $S3_BUCKET.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { and, eq, gte, inArray, isNull, lt, notInArray, or, sql } from "drizzle-orm";
import { isPostgresConfigured } from "../src/db/database-config";
import { ensurePlayerColorColumns } from "../src/db/player-columns";
import { ensurePlayerListIndexes } from "../src/db/player-list-indexes";
import { ensurePlayerSearchIndex } from "../src/db/player-search";
import { getPostgresDb } from "../src/db/postgres";
import { ingestJobs, playerAssets, players } from "../src/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "../src/db/vn-lock-guard";
import { recordVnAuditLog } from "../src/lib/admin/audit-log";
import { syncRedeemCodesFromFcmhub } from "../src/lib/codes/sync";
import {
  BASE_CARD_SYNC_LIMIT,
  BASE_PROGRAM_GOLD,
  BASE_PROGRAM_SILVER,
  enqueueBaseCardDiscoveries,
} from "../src/lib/catalog/base-cards";
import {
  isPlayerCardImageKind,
  isPlayerLoopImageKind,
} from "../src/lib/domain/player";
import type { IngestJobKind } from "../src/lib/catalog/repository";
import {
  catalogProgramLogoSlugs,
  programLogoSlug,
  programLogoUpstreamUrl,
} from "../src/lib/catalog/programs";
import { backfillMissingEventProgramIds } from "../src/lib/catalog/event-program-resolver";
import {
  programIdsToSync,
  programLogoUrlsBySlug,
  RECENT_REFRESH_LIMIT,
  RECENT_REFRESH_MS,
  selectDriftedCards,
  selectRecentRefreshIds,
  type StoredCardSummary,
} from "../src/lib/catalog/sync-plan";
import { isDeclinedSyncProgram } from "../src/lib/catalog/sync-programs";
import { takeSitemapHead } from "../src/lib/ingest/sitemap-head";
import {
  planCatalogUploads,
  type CatalogUploadCandidate,
} from "../src/lib/catalog/object-keys";
import {
  CATALOG_OBJECT_CACHE_CONTROL,
  catalogBucket,
  createS3Client,
  objectExists,
  uploadCatalogObjects,
} from "../src/lib/catalog/s3-uploads";
import { getPlayerCatalog } from "../src/lib/catalog/runtime";
import { runIngestBatch } from "../src/lib/ingest/runner";
import {
  isBaseGoldOrSilverArt,
  listBaseCardEntries,
  listSourceCardEntries,
  searchCardsAfter,
  type BaseCardSearchEntry,
} from "../src/lib/providers/renderz/base-card-search";
import { RenderzClient } from "../src/lib/providers/renderz/client";
import { fetchAllowlistedImage } from "../src/lib/providers/renderz/image-proxy";
import {
  listUpstreamPrograms,
  type UpstreamProgramEntry,
} from "../src/lib/providers/renderz/programs-parser";
import { getRenderzSource } from "../src/lib/providers/renderz/renderz-source";

const DB_ATTEMPTS = 3;
const DEFAULT_SYNC_BUDGET_MS = 165 * 60 * 1000;
const INGEST_SLICE = 15;
const IMAGE_HEAL_MS = 3 * 24 * 60 * 60 * 1000;
const PROGRAM_LOGO_LIMIT = 20;

function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const cause = (error as { cause?: unknown }).cause;
  return cause instanceof Error ? `${error.message} (${cause.message})` : error.message;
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

async function ingestQueuedPlayers(
  deadline: number,
  label: string,
  afterSlice?: (since: number) => Promise<void>,
  kind: IngestJobKind = "discovery",
): Promise<{ succeeded: number; failed: number; idle: boolean }> {
  const catalog = getPlayerCatalog();
  const source = getRenderzSource();
  const totals = { succeeded: 0, failed: 0, idle: false };
  let processed = 0;
  let sliceStart = Date.now();
  while (Date.now() < deadline) {
    const batch = await runIngestBatch(catalog, source, {
      limit: 1,
      consecutiveOldStop: 0,
      kind,
      onProgress: (message) => console.log(message),
    });
    if (batch.processed === 0) {
      totals.idle = true;
      break;
    }
    totals.succeeded += batch.succeeded;
    totals.failed += batch.failed;
    processed += 1;
    if (processed % INGEST_SLICE === 0) {
      console.log(
        `${label} ${processed} players=${totals.succeeded} failures=${totals.failed}`,
      );
      await afterSlice?.(sliceStart);
      sliceStart = Date.now();
    }
  }
  await afterSlice?.(sliceStart);
  console.log(
    `${label} done players=${totals.succeeded} failures=${totals.failed} idle=${totals.idle}`,
  );
  return totals;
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

async function storedProgramIds(): Promise<string[]> {
  const db = getPostgresDb();
  const rows = await db.execute<{ programId: string }>(sql`
    SELECT program_id AS "programId"
    FROM players
    WHERE program_id IS NOT NULL AND program_id <> ''
    GROUP BY program_id
    ORDER BY max(added_at) DESC NULLS LAST
  `);
  return rows.rows.map((row) => row.programId);
}

async function loadUpstreamPrograms(
  headOnly: boolean,
): Promise<UpstreamProgramEntry[]> {
  const client = new RenderzClient();
  try {
    const programs = await listUpstreamPrograms(client, {
      maxPages: headOnly ? 1 : 10,
      shouldStopAfterPage: (page) =>
        page.length > 0 && page.every((entry) => isDeclinedSyncProgram(entry.id)),
    });
    console.log(`upstream programs=${programs.length}`);
    return programs;
  } catch (error) {
    console.error(`upstream programs failed ${describeError(error)}`);
    return [];
  }
}

async function discoverSelectedPrograms(
  startedAt: number,
  deadline: number,
  upstreamProgramIds: readonly string[],
  afterSlice?: (since: number) => Promise<void>,
  newOnly = false,
): Promise<{ succeeded: number; failed: number; idle: boolean }> {
  if (Date.now() >= deadline) {
    return { succeeded: 0, failed: 0, idle: false };
  }
  const catalog = getPlayerCatalog();
  const client = new RenderzClient();
  return withDbRetry("selected programs", async () => {
    const db = getPostgresDb();
    const stored = await storedProgramIds();
    const allToSync = programIdsToSync(stored, upstreamProgramIds);
    const headSet = new Set([
      ...upstreamProgramIds,
      "PROGRAM_ICONS",
      "PROGRAM_HEROS8",
    ]);
    const programIds = newOnly
      ? allToSync.filter((id) => headSet.has(id))
      : allToSync;
    const extras = allToSync.length - programIdsToSync([]).length;
    console.log(
      `programs=${programIds.length} newEvents=${extras} headPrograms=${newOnly}`,
    );
    if (programIds.length === 0) {
      return { succeeded: 0, failed: 0, idle: true };
    }
    const existingRows = await db.select({ id: players.id }).from(players);
    const existing = new Set(existingRows.map((row) => row.id));
    console.log(`known players=${existing.size}`);
    const pending: Array<{ id: string; slug: string }> = [];
    for (const programId of programIds) {
      if (Date.now() >= deadline) {
        break;
      }
      const listed = await listSourceCardEntries(programId, client);
      const missing = listed.filter((entry) => !existing.has(entry.id));
      pending.push(...missing);
      console.log(
        `program ${programId} listed=${listed.length} missing=${missing.length}`,
      );
    }
    console.log(`selected programs pending=${pending.length}`);
    if (pending.length === 0) {
      return { succeeded: 0, failed: 0, idle: true };
    }
    await enqueueBaseCardDiscoveries(catalog, pending, startedAt);
    return ingestQueuedPlayers(deadline, "selected programs", afterSlice);
  });
}

async function discoverSitemapHead(
  startedAt: number,
  deadline: number,
  afterSlice?: (since: number) => Promise<void>,
): Promise<{ succeeded: number; failed: number; idle: boolean }> {
  if (Date.now() >= deadline) {
    return { succeeded: 0, failed: 0, idle: false };
  }
  const catalog = getPlayerCatalog();
  const source = getRenderzSource();
  console.log("reading sitemap head");
  const entries = await source.listSitemapEntries();
  return withDbRetry("sitemap head", async () => {
    const db = getPostgresDb();
    const existingRows = await db.select({ id: players.id }).from(players);
    const skippedRows = await db
      .select({ playerId: ingestJobs.playerId })
      .from(ingestJobs)
      .where(eq(ingestJobs.status, "skipped"));
    const settled = new Set([
      ...existingRows.map((row) => row.id),
      ...skippedRows.map((row) => row.playerId),
    ]);
    const fresh = takeSitemapHead(entries, (id) => settled.has(id));
    console.log(`sitemap=${entries.length} head=${fresh.length}`);
    if (fresh.length === 0) {
      return { succeeded: 0, failed: 0, idle: true };
    }
    await enqueueBaseCardDiscoveries(catalog, fresh, startedAt);
    return ingestQueuedPlayers(deadline, "sitemap head", afterSlice);
  });
}

async function discoverBaseCards(
  startedAt: number,
  deadline: number,
  prelisted?: readonly BaseCardSearchEntry[],
  afterSlice?: (since: number) => Promise<void>,
): Promise<{ succeeded: number; failed: number; idle: boolean }> {
  const catalog = getPlayerCatalog();
  const listed =
    prelisted !== undefined
      ? [...prelisted]
      : (console.log("reading base gold and silver cards"),
        await listBaseCardEntries());
  console.log(`base cards listed=${listed.length}`);
  return withDbRetry("base cards", async () => {
    const db = getPostgresDb();
    const existingRows = await db.select({ id: players.id }).from(players);
    const existing = new Set(existingRows.map((row) => row.id));
    const pending = listed
      .filter((entry) => !existing.has(entry.id))
      .slice(0, BASE_CARD_SYNC_LIMIT);
    console.log(`base cards pending=${pending.length} limit=${BASE_CARD_SYNC_LIMIT}`);
    if (pending.length === 0 || Date.now() >= deadline) {
      return { succeeded: 0, failed: 0, idle: pending.length === 0 };
    }
    await enqueueBaseCardDiscoveries(catalog, pending, startedAt);
    return ingestQueuedPlayers(deadline, "base cards", afterSlice);
  });
}

async function refreshRecentPlayers(
  startedAt: number,
  deadline: number,
  afterSlice?: (since: number) => Promise<void>,
): Promise<{ succeeded: number; failed: number; idle: boolean }> {
  if (Date.now() >= deadline) {
    return { succeeded: 0, failed: 0, idle: false };
  }
  const catalog = getPlayerCatalog();
  return withDbRetry("recent refresh", async () => {
    const db = getPostgresDb();
    const cutoff = startedAt - RECENT_REFRESH_MS;
    const rows = await db
      .select({
        id: players.id,
        slug: players.slug,
        addedAt: players.addedAt,
        fetchedAt: players.fetchedAt,
        programId: players.programId,
      })
      .from(players)
      .where(
        and(
          gte(players.addedAt, cutoff),
          lt(players.fetchedAt, startedAt),
          isNull(players.vnLockedAt),
          isNull(players.archivedAt),
          or(
            isNull(players.programId),
            notInArray(players.programId, [BASE_PROGRAM_GOLD, BASE_PROGRAM_SILVER]),
          ),
        ),
      );
    const pending = selectRecentRefreshIds(
      rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        addedAt: row.addedAt ?? undefined,
        fetchedAt: row.fetchedAt,
        programId: row.programId ?? undefined,
      })),
      startedAt,
    );
    console.log(
      `recent refresh candidates=${rows.length} queued=${pending.length} limit=${RECENT_REFRESH_LIMIT}`,
    );
    if (pending.length === 0) {
      return { succeeded: 0, failed: 0, idle: true };
    }
    const cleared = await clearOpenJobs("refresh");
    console.log(`recent refresh clearedPending=${cleared}`);
    for (const [index, entry] of pending.entries()) {
      await catalog.enqueueRefresh(entry.id, entry.slug, startedAt + index);
    }
    return ingestQueuedPlayers(deadline, "recent refresh", afterSlice, "refresh");
  });
}

/**
 * Page every RenderZ card by asset id and re-fetch stored cards whose OVR or
 * position moved. Cards left over when the budget runs out still differ, so
 * the next run picks them up.
 */
async function refreshDriftedPlayers(
  startedAt: number,
  deadline: number,
  afterSlice?: (since: number) => Promise<void>,
): Promise<{
  succeeded: number;
  failed: number;
  idle: boolean;
  baseCards: BaseCardSearchEntry[];
}> {
  if (Date.now() >= deadline) {
    return { succeeded: 0, failed: 0, idle: false, baseCards: [] };
  }
  const catalog = getPlayerCatalog();
  const client = new RenderzClient();
  const stored = await withDbRetry("drift stored", async () => {
    const rows = await getPostgresDb()
      .select({
        id: players.id,
        slug: players.slug,
        rating: players.rating,
        position: players.position,
      })
      .from(players)
      .where(and(isNull(players.vnLockedAt), isNull(players.archivedAt)));
    return new Map<string, StoredCardSummary>(
      rows.map((row) => [
        row.id,
        { slug: row.slug, rating: row.rating, position: row.position ?? undefined },
      ]),
    );
  });
  const drifted: Array<{ id: string; slug: string }> = [];
  const baseCards: BaseCardSearchEntry[] = [];
  const seenBase = new Set<string>();
  let afterId = 0;
  let pages = 0;
  while (Date.now() < deadline) {
    const cards = await searchCardsAfter(afterId, client);
    if (cards.length === 0) {
      break;
    }
    pages += 1;
    afterId = Number(cards.at(-1)!.id);
    drifted.push(...selectDriftedCards(stored, cards));
    for (const card of cards) {
      if (isBaseGoldOrSilverArt(card) && !seenBase.has(card.id)) {
        seenBase.add(card.id);
        baseCards.push({ id: card.id, slug: card.slug });
      }
    }
  }
  console.log(
    `drift pages=${pages} stored=${stored.size} drifted=${drifted.length} baseCards=${baseCards.length}`,
  );
  if (drifted.length === 0) {
    return { succeeded: 0, failed: 0, idle: true, baseCards };
  }
  const result = await withDbRetry("drift refresh", async () => {
    const cleared = await clearOpenJobs("refresh");
    console.log(`drift refresh clearedPending=${cleared}`);
    for (const [index, entry] of drifted.entries()) {
      await catalog.enqueueRefresh(entry.id, entry.slug, startedAt + index);
    }
    return ingestQueuedPlayers(deadline, "drift refresh", afterSlice, "refresh");
  });
  return { ...result, baseCards };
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
      // Prefer committed files, then signed URLs from /programs/__data.json;
      // the unsigned RenderZ host 404s for program logos.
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

async function loadUploadCandidates(
  startedAt: number,
  replacePlayerArt: boolean,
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

  const icons = await db.execute<AssetRow>(sql`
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
  `);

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

async function uploadFetchedSince(
  since: number,
  bucket: string,
  replacePlayerArt = false,
): Promise<{ uploaded: number; requiredFailed: number }> {
  const candidates = await loadUploadCandidates(since, replacePlayerArt);
  const jobs = planCatalogUploads(candidates);
  console.log(`upload candidates=${candidates.length} objects=${jobs.length}`);
  if (jobs.length === 0) {
    return { uploaded: 0, requiredFailed: 0 };
  }
  const images = await uploadCatalogObjects(createS3Client(), bucket, jobs);
  return { uploaded: images.uploaded, requiredFailed: images.requiredFailed };
}

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is required");
  }
  const bucket = catalogBucket();
  const startedAt = Date.now();
  const deadline = syncDeadline(startedAt);
  const headOnly = process.env.CATALOG_SYNC_MODE === "head";
  console.log(
    `catalog sync start mode=${headOnly ? "head" : "full"} bucket=${bucket} budgetMs=${deadline - startedAt}`,
  );
  const db = getPostgresDb();
  await ensurePlayerColorColumns(db);
  await ensurePlayerSearchIndex(db);
  await ensurePlayerListIndexes(db);
  await ensureVnProtectionAndAuditSchema(db);
  const cleared = await clearOpenJobs("discovery");
  console.log(`clearedPendingDiscovery=${cleared}`);

  try {
    const codeSync = await syncRedeemCodesFromFcmhub({
      force: true,
      ignoreCooldown: true,
    });
    console.log(
      `codes sync synced=${codeSync.synced} active=${codeSync.activeCount} expired=${codeSync.expiredCount} added=${codeSync.added} updated=${codeSync.updated}` +
        (codeSync.error ? ` error=${codeSync.error}` : ""),
    );
  } catch (error) {
    console.warn(`codes sync warning: ${describeError(error)}`);
  }

  const uploadTotals = { uploaded: 0, requiredFailed: 0 };
  const uploadSlice = (replacePlayerArt: boolean) => async (since: number) => {
    const images = await uploadFetchedSince(since, bucket, replacePlayerArt);
    uploadTotals.uploaded += images.uploaded;
    uploadTotals.requiredFailed += images.requiredFailed;
  };

  if (!headOnly) {
    const healed = await uploadFetchedSince(startedAt - IMAGE_HEAL_MS, bucket);
    uploadTotals.uploaded += healed.uploaded;
    uploadTotals.requiredFailed += healed.requiredFailed;
  }

  const upstreamPrograms = await loadUpstreamPrograms(headOnly);
  const upstreamProgramIds = upstreamPrograms.map((program) => program.id);
  const upstreamLogoUrls = programLogoUrlsBySlug(upstreamPrograms);

  const head = await discoverSitemapHead(startedAt, deadline, uploadSlice(false));
  const selected = head.idle
    ? await discoverSelectedPrograms(
        startedAt,
        deadline,
        upstreamProgramIds,
        uploadSlice(false),
        headOnly,
      )
    : { succeeded: 0, failed: 0, idle: false };
  if (head.idle) {
    const logoProgramIds = headOnly
      ? upstreamProgramIds
      : programIdsToSync(await storedProgramIds(), upstreamProgramIds);
    await uploadMissingProgramLogos(
      logoProgramIds,
      upstreamLogoUrls,
      bucket,
      !headOnly,
    );
  }
  const fullReady = head.idle && selected.idle && !headOnly;
  const refreshed = fullReady
    ? await refreshRecentPlayers(startedAt, deadline, uploadSlice(true))
    : { succeeded: 0, failed: 0, idle: false };
  const drift =
    fullReady && refreshed.idle
      ? await refreshDriftedPlayers(startedAt, deadline, uploadSlice(true))
      : { succeeded: 0, failed: 0, idle: false, baseCards: [] };
  const baseCards =
    fullReady && refreshed.idle && drift.idle
      ? await discoverBaseCards(
          startedAt,
          deadline,
          drift.baseCards,
          uploadSlice(false),
        )
      : { succeeded: 0, failed: 0, idle: false };

  const playersAdded =
    head.succeeded + refreshed.succeeded + drift.succeeded + selected.succeeded + baseCards.succeeded;
  const playerFailures =
    head.failed + refreshed.failed + drift.failed + selected.failed + baseCards.failed;

  // Link any newly discovered Icon / Hero / Classic cards to their event program
  // (e.g. if an Icon arrived before the first regular card of a brand-new event).
  try {
    const linkedEvents = await backfillMissingEventProgramIds(db);
    if (linkedEvents > 0) {
      console.log(`linked event_program_id for ${linkedEvents} cross-event cards`);
    }
  } catch (error) {
    console.warn(`event_program_id backfill warning: ${describeError(error)}`);
  }

  // Record audit log entries if any newly discovered cards automatically
  // received a per-program VN OVR offset during this sync run.
  try {
    const autoAdjusted = await db.execute<{
      prog: string;
      ovr_offset: number;
      n: number;
      sample: Array<{ id: string; name: string; from: number; to: number }>;
    }>(sql`
      SELECT
        coalesce(event_program_id, program_id, 'UNKNOWN') AS prog,
        (rating - vn_base_rating)::int AS ovr_offset,
        count(*)::int AS n,
        (
          SELECT coalesce(jsonb_agg(item), '[]'::jsonb)
          FROM (
            SELECT id, name, vn_base_rating AS "from", rating AS "to"
            FROM players p2
            WHERE p2.discovered_at >= ${startedAt}
              AND p2.vn_locked_at >= ${startedAt}
              AND p2.vn_base_rating IS NOT NULL
              AND coalesce(p2.event_program_id, p2.program_id, 'UNKNOWN') = coalesce(p.event_program_id, p.program_id, 'UNKNOWN')
              AND (p2.rating - p2.vn_base_rating) = (p.rating - p.vn_base_rating)
            ORDER BY p2.rating DESC, p2.name ASC
            LIMIT 6
          ) item
        ) AS sample
      FROM players p
      WHERE p.discovered_at >= ${startedAt}
        AND p.vn_locked_at >= ${startedAt}
        AND p.vn_base_rating IS NOT NULL
        AND p.rating <> p.vn_base_rating
      GROUP BY 1, 2
      ORDER BY n DESC
    `);
    for (const row of autoAdjusted.rows) {
      const offsetLabel =
        row.ovr_offset > 0 ? `+${row.ovr_offset}` : String(row.ovr_offset);
      await recordVnAuditLog(db, {
        action: "sync_auto_offset",
        source: "sync",
        summary: `Sync tự động áp ${offsetLabel} OVR cho ${row.n} thẻ mới (${row.prog})`,
        programIds: [row.prog],
        ovrOffset: Number(row.ovr_offset),
        affectedCount: Number(row.n),
        details: {
          mode: headOnly ? "head" : "full",
          sample: row.sample ?? [],
        },
        createdAt: Date.now(),
      });
      console.log(
        `vn auto-offset summary prog=${row.prog} offset=${offsetLabel} count=${row.n}`,
      );
    }
  } catch (error) {
    console.warn(`vn auto-offset audit log warning: ${describeError(error)}`);
  }

  console.log(
    `catalog sync done players=${playersAdded} playerFailures=${playerFailures} uploaded=${uploadTotals.uploaded} imageFailures=${uploadTotals.requiredFailed}`,
  );
  if ((playerFailures > 0 && playersAdded === 0) || uploadTotals.requiredFailed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(describeError(error));
  process.exit(1);
});
