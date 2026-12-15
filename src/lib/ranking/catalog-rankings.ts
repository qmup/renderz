import { and, gte, isNull, ne, or, sql } from "drizzle-orm";
import { getPostgresDb } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import {
  buildPositionRankingsSnapshot,
  type PlayerPositionBadge,
  type PositionRankingsSnapshot,
  type RankablePlayerRow,
  type RankedPlayerEntry,
  type RankedPosition,
} from "@/lib/ranking/position-ranker";

const CACHE_TTL_MS = 15 * 60 * 1000;
/** Minimum OVR included in position meta rankings (skips low-OVR base silver/gold fodder). */
export const RANKING_MIN_OVR = 100;

type RankingCacheStore = {
  snapshot?: PositionRankingsSnapshot;
  stamp?: string;
  inflight?: Promise<PositionRankingsSnapshot>;
};

const globalRankingStore = globalThis as typeof globalThis & {
  __fcvnRankingCache?: RankingCacheStore;
};
const rankingStore: RankingCacheStore =
  globalRankingStore.__fcvnRankingCache ??
  (globalRankingStore.__fcvnRankingCache = {});

export function clearPositionRankingsCache(): void {
  rankingStore.snapshot = undefined;
  rankingStore.stamp = undefined;
  rankingStore.inflight = undefined;
}

async function fetchRankingsStamp(): Promise<string> {
  const db = getPostgresDb();
  const res = await db.execute<{
    max_lock: string;
    max_fetch: string;
    cnt: string;
    rating_sum: string;
  }>(sql`
    SELECT
      COALESCE(MAX(vn_locked_at), 0)::text AS max_lock,
      COALESCE(MAX(fetched_at), 0)::text AS max_fetch,
      COUNT(*)::text AS cnt,
      COALESCE(SUM(rating), 0)::text AS rating_sum
    FROM players
    WHERE archived_at IS NULL AND rating >= ${RANKING_MIN_OVR}
  `);
  const row = res.rows[0];
  if (!row) return "0|0|0|0";
  return `${row.max_lock}|${row.max_fetch}|${row.cnt}|${row.rating_sum}`;
}

async function computeRankingsSnapshot(): Promise<PositionRankingsSnapshot> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      id: players.id,
      slug: players.slug,
      name: players.name,
      cardName: players.cardName,
      rating: players.rating,
      position: players.position,
      altPositions: players.altPositions,
      programId: players.programId,
      eventProgramId: players.eventProgramId,
      programName: players.programName,
      auctionable: players.auctionable,
      heightCm: players.heightCm,
      weakFoot: players.weakFoot,
      skillMovesLevel: players.skillMovesLevel,
      workRateAtt: players.workRateAtt,
      workRateDef: players.workRateDef,
      stats: players.stats,
      playStyles: players.playStyles,
      traits: players.traits,
      availableImageKinds: players.availableImageKinds,
      nameColor: players.nameColor,
      ratingColor: players.ratingColor,
      positionColor: players.positionColor,
      starSigningsBuy: players.starSigningsBuy,
      addedAt: players.addedAt,
    })
    .from(players)
    .where(
      and(
        isNull(players.archivedAt),
        gte(players.rating, RANKING_MIN_OVR),
        // Exclude unobtainable PvE AI boss NPCs (e.g. Scream Team 230-250cm monsters)
        or(isNull(players.nationName), ne(players.nationName, "NationName_0")),
      ),
    );

  const mapped: RankablePlayerRow[] = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    cardName: row.cardName ?? undefined,
    rating: row.rating,
    position: row.position ?? undefined,
    altPositions: row.altPositions ?? [],
    programId: row.programId ?? undefined,
    eventProgramId: row.eventProgramId ?? undefined,
    programName: row.programName ?? undefined,
    auctionable: row.auctionable ?? undefined,
    heightCm: row.heightCm ?? undefined,
    weakFoot: row.weakFoot ?? undefined,
    skillMovesLevel: row.skillMovesLevel ?? undefined,
    workRateAtt: row.workRateAtt ?? undefined,
    workRateDef: row.workRateDef ?? undefined,
    stats: row.stats ?? [],
    playStyles: row.playStyles ?? [],
    traits: row.traits ?? [],
    availableImageKinds: row.availableImageKinds ?? [],
    nameColor: row.nameColor ?? undefined,
    ratingColor: row.ratingColor ?? undefined,
    positionColor: row.positionColor ?? undefined,
    starSigningsBuy: row.starSigningsBuy ?? undefined,
    addedAt: row.addedAt ?? undefined,
  }));

  return buildPositionRankingsSnapshot(mapped);
}

export async function getPositionRankingsSnapshot(): Promise<PositionRankingsSnapshot> {
  const now = Date.now();
  const stamp = await fetchRankingsStamp();
  if (
    rankingStore.snapshot &&
    rankingStore.stamp === stamp &&
    now - rankingStore.snapshot.generatedAt < CACHE_TTL_MS
  ) {
    return rankingStore.snapshot;
  }
  if (!rankingStore.inflight) {
    rankingStore.inflight = computeRankingsSnapshot()
      .then((snap) => {
        rankingStore.snapshot = snap;
        rankingStore.stamp = stamp;
        rankingStore.inflight = undefined;
        return snap;
      })
      .catch((error) => {
        rankingStore.inflight = undefined;
        throw error;
      });
  }
  return rankingStore.inflight;
}

export async function getPlayerPositionBadges(
  playerId: string,
): Promise<PlayerPositionBadge[]> {
  const snap = await getPositionRankingsSnapshot();
  return snap.badgesByPlayerId.get(playerId) ?? [];
}

export type BestRankingFilters = {
  position: RankedPosition;
  includeAlt: boolean;
  minOvr?: number;
  maxOvr?: number;
  minPlayStyleLevel?: number;
  auctionableOnly?: boolean;
  inShopOnly?: boolean;
  search?: string;
  page: number;
  pageSize: number;
};

export type BestRankingQueryResult = {
  position: RankedPosition;
  includeAlt: boolean;
  totalInPosition: number;
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
  items: RankedPlayerEntry[];
  positionCounts: Record<RankedPosition, number>;
};

export async function queryBestPlayersByPosition(
  filters: BestRankingFilters,
): Promise<BestRankingQueryResult> {
  const snap = await getPositionRankingsSnapshot();
  const baseList = filters.includeAlt
    ? snap.withAltByPosition[filters.position]
    : snap.primaryByPosition[filters.position];

  const needle = (filters.search ?? "").trim().toLowerCase();

  const filtered = baseList.filter((entry) => {
    const p = entry.player;
    if (filters.minOvr !== undefined && p.rating < filters.minOvr) {
      return false;
    }
    if (filters.maxOvr !== undefined && p.rating > filters.maxOvr) {
      return false;
    }
    if (filters.auctionableOnly && p.auctionable !== true) {
      return false;
    }
    if (filters.inShopOnly && p.starSigningsBuy === undefined) {
      return false;
    }
    if (
      filters.minPlayStyleLevel !== undefined &&
      !p.playStyles.some((ps) => (ps.level ?? 1) >= filters.minPlayStyleLevel!)
    ) {
      return false;
    }
    if (needle) {
      const hay = `${p.name} ${p.cardName ?? ""} ${p.id} ${p.programName ?? ""}`.toLowerCase();
      if (!hay.includes(needle)) {
        return false;
      }
    }
    return true;
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / filters.pageSize));
  const safePage = Math.max(1, Math.min(filters.page, totalPages));
  const start = (safePage - 1) * filters.pageSize;

  const positionCounts = {} as Record<RankedPosition, number>;
  for (const [pos, list] of Object.entries(
    filters.includeAlt ? snap.withAltByPosition : snap.primaryByPosition,
  )) {
    positionCounts[pos as RankedPosition] = list.length;
  }

  return {
    position: filters.position,
    includeAlt: filters.includeAlt,
    totalInPosition: baseList.length,
    totalFiltered,
    page: safePage,
    pageSize: filters.pageSize,
    totalPages,
    items: filtered.slice(start, start + filters.pageSize),
    positionCounts,
  };
}
