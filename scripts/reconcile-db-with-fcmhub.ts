/**
 * Reconcile every existing active player in Postgres against FC Mobile VN
 * (`https://vn.fcmhub.com/players`) by scanning per-OVR buckets (auto-splitting
 * any bucket > 95 pages by `tradeable=yes`/`no` and then by position so we
 * NEVER hit FCMHub's 100-page pagination cap):
 *
 * - Strictly inspects ONLY cards already present in `players` (never inserts
 *   unrelated cards from FCMHub).
 * - Skips cards already synced from FCMHub whose fields match.
 * - Batch-updates mismatched / legacy RenderZ cards to native VN data (OVR,
 *   stats, PlayStyles, Traits, Star Signings prices, colors, FCMHub art URLs)
 *   while preserving `addedAt`, `discoveredAt`, `skills`, `relatedCardIds`,
 *   and `loop-f*` / `skill-*` assets.
 * - Soft-deletes (`archived_at = now`) any active DB card not found anywhere
 *   on `vn.fcmhub.com` ONLY after 100% of buckets & pages succeed with 0 failures.
 * - Saves checkpoints (`reconcile-fcmhub-checkpoint.json`) after every completed
 *   bucket and writes a full audit report (`reconcile-fcmhub-report.json`).
 *
 * Usage:
 *   npx --yes tsx --env-file=.env.local scripts/reconcile-db-with-fcmhub.ts
 *   npx --yes tsx --env-file=.env.local scripts/reconcile-db-with-fcmhub.ts --dry-run
 *   npx --yes tsx --env-file=.env.local scripts/reconcile-db-with-fcmhub.ts --reset
 */
import { readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { isPostgresConfigured } from "../src/db/database-config";
import { getPostgresDb } from "../src/db/postgres";
import { playerAssets, players } from "../src/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "../src/db/vn-lock-guard";
import {
  isPlayerLoopImageKind,
  playerAssetRowSchema,
  type AvailableImageKind,
  type PlayerImageKind,
} from "../src/lib/domain/player";
import {
  FCMHUB_VN_ORIGIN,
  parseFcmhubPlayersHtml,
  type FcmhubParsedCard,
} from "../src/lib/providers/fcmhub/player-parser";
import { loadManuallyEditedPlayerIds } from "../src/lib/providers/fcmhub/sync-players";

const CHECKPOINT_PATH = path.join(process.cwd(), "reconcile-fcmhub-checkpoint.json");
const REPORT_PATH = path.join(process.cwd(), "reconcile-fcmhub-report.json");
const PAGE_SIZE = 48;
const MAX_SAFE_PAGES_PER_QUERY = 95;
const MIN_EXPECTED_FCMHUB_SEEN = 50_000;
const SOFT_DELETE_BATCH_SIZE = 500;
const PAGE_MAX_RETRIES = 8;
const FETCH_TIMEOUT_MS = 20_000;
const FCMHUB_FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
} as const;
const ALL_POSITIONS = [
  "LW", "ST", "CF", "RW",
  "LM", "CAM", "RM",
  "CM", "CDM",
  "LWB", "RWB",
  "LB", "CB", "RB",
  "GK",
] as const;

const VERCEL_INVALIDATE_URL =
  "https://api.vercel.com/v1/edge-cache/invalidate-by-tags?projectIdOrName=prj_qaczLSOtZsp156aOYHZ8ULy4uv2P&teamId=team_Os99QO6BurA8ahyo9Fevqp7L";

type DbPlayerSnapshot = {
  id: string;
  cardName: string | null;
  rating: number;
  position: string | null;
  programId: string | null;
  programName: string | null;
  eventProgramId: string | null;
  auctionable: boolean | null;
  starSigningsBuy: number | null;
  starSigningsSell: number | null;
  totalStats: number | null;
  playStylesCount: number;
  traitsCount: number;
  availableImageKinds: AvailableImageKind[];
  vnLockedAt: number | null;
  vnBaseRating: number | null;
  isAlreadyFcmhub: boolean;
};

type CheckpointState = {
  minOvr: number;
  maxOvr: number;
  completedOvrs: number[];
  seenIds: string[];
  failedQueries: string[];
  totalPagesScanned: number;
  stats: {
    matchedInDb: number;
    updated: number;
    unchanged: number;
    skippedManual: number;
  };
  startedAt: number;
  updatedAt: number;
};

function needsReconcileUpdate(
  existing: DbPlayerSnapshot,
  card: FcmhubParsedCard,
): boolean {
  if (!existing.isAlreadyFcmhub) return true;
  const p = card.player;
  if (existing.rating !== p.rating) return true;
  if ((existing.position ?? undefined) !== p.position) return true;
  if ((existing.programId ?? undefined) !== p.programId) return true;
  if (p.programName && (existing.programName ?? undefined) !== p.programName) {
    return true;
  }
  if (
    card.eventProgramId &&
    (existing.eventProgramId ?? undefined) !== card.eventProgramId
  ) {
    return true;
  }
  if ((existing.auctionable ?? undefined) !== p.auctionable) return true;
  if ((existing.starSigningsBuy ?? undefined) !== p.starSigningsBuy) return true;
  if ((existing.starSigningsSell ?? undefined) !== p.starSigningsSell) return true;
  if (
    p.totalStats !== undefined &&
    existing.totalStats !== null &&
    existing.totalStats !== p.totalStats
  ) {
    return true;
  }
  if (existing.playStylesCount !== p.playStyles.length) return true;
  if (existing.traitsCount !== p.traits.length) return true;
  if (existing.vnLockedAt !== null && existing.vnBaseRating !== null) return true;
  return false;
}

class AdaptiveFcmhubFetcher {
  private lastRequestAt = 0;
  // ~17 req/min (~1,020 req/hr) stays comfortably below FCMHub's ~1,200 req/hr rolling cap.
  private intervalMs = 3_500;
  private cleanStreak = 0;

  private async waitTurn(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < this.intervalMs) {
      await new Promise((resolve) => setTimeout(resolve, this.intervalMs - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  async fetchQueryPage(queryBase: string, page: number) {
    const url = `${FCMHUB_VN_ORIGIN}/players?${queryBase}&pageSize=${PAGE_SIZE}&page=${page}`;
    let lastError: unknown;
    for (let attempt = 1; attempt <= PAGE_MAX_RETRIES; attempt += 1) {
      await this.waitTurn();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(url, {
          method: "GET",
          headers: FCMHUB_FETCH_HEADERS,
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status === 429) {
          const retryAfterRaw = res.headers.get("retry-after");
          const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
          const baseBackoffMs = Math.min(900_000, 90_000 * attempt);
          const retryAfterMs =
            Number.isFinite(retryAfterSec) && retryAfterSec > 0
              ? Math.ceil(retryAfterSec) * 1_000 + 10_000
              : 0;
          const waitMs = Math.max(baseBackoffMs, retryAfterMs);
          this.intervalMs = Math.min(5_500, this.intervalMs + 500);
          this.cleanStreak = 0;
          console.warn(
            `429 on ${queryBase} p=${page} (attempt ${attempt}/${PAGE_MAX_RETRIES}); retry-after=${retryAfterRaw ?? "none"} wait=${Math.round(waitMs / 1000)}s nextInterval=${this.intervalMs}ms`,
          );
          if (attempt < PAGE_MAX_RETRIES) {
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            continue;
          }
          throw new Error(`FCMHub HTTP 429 for ${url}`);
        }
        if (!res.ok) {
          throw new Error(`FCMHub HTTP ${res.status} for ${url}`);
        }
        const html = await res.text();
        this.cleanStreak += 1;
        if (this.cleanStreak >= 40 && this.intervalMs > 3_500) {
          this.intervalMs = Math.max(3_500, this.intervalMs - 250);
          this.cleanStreak = 0;
        }
        return parseFcmhubPlayersHtml(html, { fetchedAt: Date.now() });
      } catch (error) {
        lastError = error;
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes("HTTP 429")) {
          throw error;
        }
        const waitMs = Math.min(60_000, 3_000 * 2 ** (attempt - 1));
        console.warn(
          `error on ${queryBase} p=${page} (attempt ${attempt}/${PAGE_MAX_RETRIES}): ${msg}; wait=${Math.round(waitMs / 1000)}s`,
        );
        if (attempt < PAGE_MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError;
  }
}

async function batchUpdatePlayersFromFcmhub(
  items: ReadonlyArray<{ existing: DbPlayerSnapshot; card: FcmhubParsedCard }>,
): Promise<void> {
  if (items.length === 0) return;
  const db = getPostgresDb();
  const ids = items.map((item) => item.card.player.id);

  const existingAssets = await db
    .select()
    .from(playerAssets)
    .where(inArray(playerAssets.playerId, ids));
  const preservedByPlayer = new Map<string, typeof existingAssets>();
  for (const asset of existingAssets) {
    const isPreserved =
      isPlayerLoopImageKind(asset.kind as PlayerImageKind) ||
      String(asset.kind).startsWith("skill-");
    if (!isPreserved) continue;
    const list = preservedByPlayer.get(asset.playerId) ?? [];
    list.push(asset);
    preservedByPlayer.set(asset.playerId, list);
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.skip_vn_program_rule', 'on', true)`,
        );
        await tx.execute(
          sql`SELECT set_config('app.allow_vn_locked_write', 'on', true)`,
        );

        for (const { existing, card } of items) {
          const p = card.player;
          const preservedLoopKinds = existing.availableImageKinds.filter((k) =>
            isPlayerLoopImageKind(k),
          );
          const mergedKinds = [
            ...new Set([...p.availableImageKinds, ...preservedLoopKinds]),
          ];
          const resolvedEventProgramId =
            card.eventProgramId ?? existing.eventProgramId ?? null;

          await tx
            .update(players)
            .set({
              slug: p.slug,
              name: p.name,
              rating: p.rating,
              firstName: p.firstName ?? null,
              lastName: p.lastName ?? null,
              cardName: p.cardName ?? null,
              position: p.position ?? null,
              altPositions: p.altPositions,
              programId: p.programId ?? null,
              programName: p.programName ?? null,
              eventProgramId: resolvedEventProgramId,
              clubName: p.clubName ?? null,
              nationName: p.nationName ?? null,
              leagueName: p.leagueName ?? null,
              auctionable: p.auctionable ?? null,
              foot: p.foot ?? null,
              weakFoot: p.weakFoot ?? null,
              skillMovesLevel: p.skillMovesLevel ?? null,
              heightCm: p.heightCm ?? null,
              weightKg: p.weightKg ?? null,
              workRateAtt: p.workRateAtt ?? null,
              workRateDef: p.workRateDef ?? null,
              birthday: p.birthday ?? null,
              stats: p.stats,
              totalStats: p.totalStats ?? null,
              traits: p.traits,
              playStyles: p.playStyles,
              starSigningsBuy: p.starSigningsBuy ?? null,
              starSigningsSell: p.starSigningsSell ?? null,
              availableImageKinds: mergedKinds,
              nameColor: p.nameColor ?? null,
              ratingColor: p.ratingColor ?? null,
              positionColor: p.positionColor ?? null,
              vnLockedAt: null,
              vnBaseRating: null,
              fetchedAt: p.fetchedAt,
              parseVersion: p.parseVersion,
            })
            .where(eq(players.id, p.id));
        }

        await tx.delete(playerAssets).where(inArray(playerAssets.playerId, ids));

        const assetMap = new Map<
          string,
          {
            playerId: string;
            kind: PlayerImageKind;
            upstreamUrl: string;
            fetchedAt: number;
          }
        >();
        for (const { card } of items) {
          const incomingKinds = new Set(card.assets.map((a) => a.kind));
          for (const rawAsset of card.assets) {
            const parsedAsset = playerAssetRowSchema.parse(rawAsset);
            assetMap.set(`${parsedAsset.playerId}:${parsedAsset.kind}`, {
              playerId: parsedAsset.playerId,
              kind: parsedAsset.kind,
              upstreamUrl: parsedAsset.upstreamUrl,
              fetchedAt: parsedAsset.fetchedAt,
            });
          }
          for (const preserved of preservedByPlayer.get(card.player.id) ?? []) {
            if (!incomingKinds.has(preserved.kind as PlayerImageKind)) {
              assetMap.set(`${preserved.playerId}:${preserved.kind}`, {
                playerId: preserved.playerId,
                kind: preserved.kind as PlayerImageKind,
                upstreamUrl: preserved.upstreamUrl,
                fetchedAt: preserved.fetchedAt,
              });
            }
          }
        }
        const assetRowsToInsert = [...assetMap.values()];
        if (assetRowsToInsert.length > 0) {
          await tx.insert(playerAssets).values(assetRowsToInsert);
        }
      });
      return;
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`DB batch attempt ${attempt}/3 failed (${msg}); retrying...`);
      await new Promise((resolve) => setTimeout(resolve, 3_000 * attempt));
    }
  }
  throw lastError;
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
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`Vercel cache invalidate warning: ${msg}`);
  }
}

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is required");
  }
  const dryRun = process.argv.includes("--dry-run");
  const reset = process.argv.includes("--reset");
  const startedAt = Date.now();

  console.log(
    `===== ${new Date(startedAt).toISOString()} reconcile (OVR-bucketed) start dryRun=${dryRun} reset=${reset} =====`,
  );

  if (reset) {
    await unlink(CHECKPOINT_PATH).catch(() => undefined);
  }

  const db = getPostgresDb();
  await ensureVnProtectionAndAuditSchema(db);
  const manuallyEditedIds = await loadManuallyEditedPlayerIds(db);

  const fcmhubCardRows = await db.execute<{ player_id: string }>(sql`
    select distinct player_id
    from player_assets
    where kind = 'card'
      and upstream_url like 'https://vn.fcmhub.com/%'
  `);
  const fcmhubCardSet = new Set(fcmhubCardRows.rows.map((r) => r.player_id));

  const activeRows = await db
    .select({
      id: players.id,
      cardName: players.cardName,
      rating: players.rating,
      position: players.position,
      programId: players.programId,
      programName: players.programName,
      eventProgramId: players.eventProgramId,
      auctionable: players.auctionable,
      starSigningsBuy: players.starSigningsBuy,
      starSigningsSell: players.starSigningsSell,
      totalStats: players.totalStats,
      playStyles: players.playStyles,
      traits: players.traits,
      availableImageKinds: players.availableImageKinds,
      vnLockedAt: players.vnLockedAt,
      vnBaseRating: players.vnBaseRating,
    })
    .from(players)
    .where(isNull(players.archivedAt));

  const dbById = new Map<string, DbPlayerSnapshot>();
  let minDbOvr = 123;
  let maxDbOvr = 60;
  for (const row of activeRows) {
    if (row.rating > 0 && row.rating < minDbOvr) minDbOvr = row.rating;
    if (row.rating > maxDbOvr) maxDbOvr = row.rating;
    dbById.set(row.id, {
      id: row.id,
      cardName: row.cardName,
      rating: row.rating,
      position: row.position,
      programId: row.programId,
      programName: row.programName,
      eventProgramId: row.eventProgramId,
      auctionable: row.auctionable,
      starSigningsBuy: row.starSigningsBuy,
      starSigningsSell: row.starSigningsSell,
      totalStats: row.totalStats,
      playStylesCount: row.playStyles.length,
      traitsCount: row.traits.length,
      availableImageKinds: row.availableImageKinds,
      vnLockedAt: row.vnLockedAt,
      vnBaseRating: row.vnBaseRating,
      isAlreadyFcmhub: fcmhubCardSet.has(row.id),
    });
  }

  // Pad by +/-2 OVR so cards whose VN OVR differs from RenderZ OVR are still seen.
  const scanMinOvr = Math.max(40, minDbOvr - 2);
  const scanMaxOvr = Math.min(130, maxDbOvr + 1);

  console.log(
    `Loaded active DB players=${dbById.size} alreadyFcmhub=${fcmhubCardSet.size} ovrRange=${scanMinOvr}..${scanMaxOvr} manualLocked=${manuallyEditedIds.size}`,
  );

  let checkpoint: CheckpointState | null = null;
  try {
    const raw = await readFile(CHECKPOINT_PATH, "utf8");
    const parsed = JSON.parse(raw) as CheckpointState;
    if (
      parsed &&
      parsed.minOvr === scanMinOvr &&
      parsed.maxOvr === scanMaxOvr &&
      Array.isArray(parsed.completedOvrs)
    ) {
      checkpoint = parsed;
      console.log(
        `Resuming checkpoint completedOvrs=${checkpoint.completedOvrs.length} seen=${checkpoint.seenIds.length} updated=${checkpoint.stats.updated}`,
      );
    }
  } catch {
    // No checkpoint yet.
  }

  const completedOvrs = new Set<number>(checkpoint?.completedOvrs ?? []);
  const seenIds = new Set<string>(checkpoint?.seenIds ?? []);
  // Reset failedQueries on start so any incomplete OVR from a previous run gets a clean retry.
  const failedQueries = new Set<string>();
  let totalPagesScanned = checkpoint?.totalPagesScanned ?? 0;
  const stats = checkpoint?.stats ?? {
    matchedInDb: 0,
    updated: 0,
    unchanged: 0,
    skippedManual: 0,
  };

  const fetcher = new AdaptiveFcmhubFetcher();

  const saveCheckpoint = async () => {
    const state: CheckpointState = {
      minOvr: scanMinOvr,
      maxOvr: scanMaxOvr,
      completedOvrs: [...completedOvrs],
      seenIds: [...seenIds],
      failedQueries: [...failedQueries],
      totalPagesScanned,
      stats,
      startedAt: checkpoint?.startedAt ?? startedAt,
      updatedAt: Date.now(),
    };
    await writeFile(CHECKPOINT_PATH, JSON.stringify(state), "utf8");
  };

  const processCards = async (cards: readonly FcmhubParsedCard[]) => {
    const batchUpdates: Array<{
      existing: DbPlayerSnapshot;
      card: FcmhubParsedCard;
    }> = [];

    for (const card of cards) {
      const id = card.player.id;
      const firstTimeSeen = !seenIds.has(id);
      seenIds.add(id);

      const existing = dbById.get(id);
      if (!existing || !firstTimeSeen) {
        continue;
      }
      stats.matchedInDb += 1;

      if (manuallyEditedIds.has(id)) {
        stats.skippedManual += 1;
        continue;
      }
      if (!needsReconcileUpdate(existing, card)) {
        stats.unchanged += 1;
        continue;
      }
      batchUpdates.push({ existing, card });
    }

    if (batchUpdates.length > 0) {
      if (!dryRun) {
        await batchUpdatePlayersFromFcmhub(batchUpdates);
        for (const { existing, card } of batchUpdates) {
          existing.rating = card.player.rating;
          existing.isAlreadyFcmhub = true;
        }
      }
      stats.updated += batchUpdates.length;
    }
  };

  /**
   * Scan a query slice (`queryBase`), automatically splitting by tradeable and
   * then by position if page 1 reports > MAX_SAFE_PAGES_PER_QUERY (95) so we
   * never hit FCMHub's 100-page pagination cap.
   */
  const scanSlice = async (
    ovr: number,
    tradeable: "all" | "yes" | "no",
    position?: string,
  ): Promise<boolean> => {
    const queryBase = position
      ? `tradeable=${tradeable}&minOvr=${ovr}&maxOvr=${ovr}&position=${position}`
      : `tradeable=${tradeable}&minOvr=${ovr}&maxOvr=${ovr}`;

    let firstPage;
    try {
      firstPage = await fetcher.fetchQueryPage(queryBase, 1);
      totalPagesScanned += 1;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`slice ${queryBase} page=1 failed: ${msg}`);
      failedQueries.add(`${queryBase}&page=1`);
      return false;
    }

    if (firstPage.cards.length === 0) {
      return true;
    }

    if (firstPage.totalPages > MAX_SAFE_PAGES_PER_QUERY) {
      if (tradeable === "all") {
        console.log(
          `OVR ${ovr} has ${firstPage.totalPages} pages (> ${MAX_SAFE_PAGES_PER_QUERY}); splitting by tradeable=yes/no`,
        );
        const okYes = await scanSlice(ovr, "yes");
        const okNo = await scanSlice(ovr, "no");
        return okYes && okNo;
      }
      if (!position) {
        console.log(
          `OVR ${ovr} tradeable=${tradeable} has ${firstPage.totalPages} pages (> ${MAX_SAFE_PAGES_PER_QUERY}); splitting by position`,
        );
        let allOk = true;
        for (const pos of ALL_POSITIONS) {
          const ok = await scanSlice(ovr, tradeable, pos);
          if (!ok) allOk = false;
        }
        return allOk;
      }
      console.error(
        `WARNING: slice ${queryBase} still exceeds ${MAX_SAFE_PAGES_PER_QUERY} pages (${firstPage.totalPages})`,
      );
      failedQueries.add(`${queryBase}:cap_exceeded_${firstPage.totalPages}`);
      return false;
    }

    await processCards(firstPage.cards);

    let sliceOk = true;
    for (let page = 2; page <= firstPage.totalPages; page += 1) {
      try {
        const parsed = await fetcher.fetchQueryPage(queryBase, page);
        totalPagesScanned += 1;
        await processCards(parsed.cards);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`slice ${queryBase} page=${page} failed: ${msg}`);
        failedQueries.add(`${queryBase}&page=${page}`);
        sliceOk = false;
      }
    }
    return sliceOk;
  };

  // Scan top-down from highest OVR (124) down to scanMinOvr (58).
  const allOvrs: number[] = [];
  for (let ovr = scanMaxOvr; ovr >= scanMinOvr; ovr -= 1) {
    allOvrs.push(ovr);
  }

  for (const ovr of allOvrs) {
    if (completedOvrs.has(ovr)) {
      continue;
    }
    const ok = await scanSlice(ovr, "all");
    if (ok) {
      completedOvrs.add(ovr);
    }
    await saveCheckpoint();
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    console.log(
      `ovr=${ovr} done (${completedOvrs.size}/${allOvrs.length}) pages=${totalPagesScanned} seen=${seenIds.size} matchedDb=${stats.matchedInDb} updated=${stats.updated} unchanged=${stats.unchanged} failed=${failedQueries.size} elapsed=${elapsedSec}s`,
    );
  }

  // Soft-delete (`archived_at = now`) cards in DB that do NOT exist on FCMHub VN.
  const missingFromFcmhub: DbPlayerSnapshot[] = [];
  for (const row of dbById.values()) {
    if (!seenIds.has(row.id) && !manuallyEditedIds.has(row.id)) {
      missingFromFcmhub.push(row);
    }
  }

  const missingByProgram: Record<string, number> = {};
  for (const row of missingFromFcmhub) {
    const key = row.eventProgramId ?? row.programId ?? "<null>";
    missingByProgram[key] = (missingByProgram[key] ?? 0) + 1;
  }

  let softDeletedCount = 0;
  const safeToSoftDelete =
    failedQueries.size === 0 &&
    completedOvrs.size === allOvrs.length &&
    seenIds.size >= MIN_EXPECTED_FCMHUB_SEEN;

  if (!safeToSoftDelete) {
    console.error(
      `SKIPPING soft-delete for safety: failedQueries=${failedQueries.size} completedOvrs=${completedOvrs.size}/${allOvrs.length} seen=${seenIds.size}`,
    );
  } else if (missingFromFcmhub.length > 0 && !dryRun) {
    const archivedAt = Date.now();
    const missingIds = missingFromFcmhub.map((r) => r.id);
    for (let i = 0; i < missingIds.length; i += SOFT_DELETE_BATCH_SIZE) {
      const slice = missingIds.slice(i, i + SOFT_DELETE_BATCH_SIZE);
      await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.allow_vn_locked_write', 'on', true)`,
        );
        await tx.execute(
          sql`SELECT set_config('app.skip_vn_program_rule', 'on', true)`,
        );
        await tx
          .update(players)
          .set({ archivedAt })
          .where(and(inArray(players.id, slice), isNull(players.archivedAt)));
      });
      softDeletedCount += slice.length;
    }
    console.log(`Soft-deleted (archived_at) ${softDeletedCount} non-VN players`);
  }

  const report = {
    completedAt: new Date().toISOString(),
    durationSec: Math.round((Date.now() - startedAt) / 1000),
    dryRun,
    scanMinOvr,
    scanMaxOvr,
    completedOvrsCount: completedOvrs.size,
    expectedOvrsCount: allOvrs.length,
    totalPagesScanned,
    failedQueries: [...failedQueries],
    fcmhubSeenTotal: seenIds.size,
    dbActiveStart: dbById.size,
    ...stats,
    missingFromFcmhubCount: missingFromFcmhub.length,
    softDeletedCount,
    safeToSoftDelete,
    missingByProgram: Object.fromEntries(
      Object.entries(missingByProgram).sort((a, b) => b[1] - a[1]),
    ),
    missingIds: missingFromFcmhub.map((r) => ({
      id: r.id,
      name: r.cardName,
      ovr: r.rating,
      prog: r.eventProgramId ?? r.programId,
    })),
  };
  await writeFile(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");

  if (!dryRun && safeToSoftDelete) {
    await unlink(CHECKPOINT_PATH).catch(() => undefined);
    await invalidateVercelPlayerListCache();
  }

  console.log(
    `===== ${new Date().toISOString()} reconcile done pages=${totalPagesScanned} seen=${seenIds.size} updated=${stats.updated} unchanged=${stats.unchanged} softDeleted=${softDeletedCount} missing=${missingFromFcmhub.length} failed=${failedQueries.size} duration=${report.durationSec}s =====`,
  );
  if (!safeToSoftDelete) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("reconcile fatal:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
