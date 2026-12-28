import type { PlayerSummary } from "@/lib/domain/player";

export type DraftPoolAEntry = {
  playerId: string;
  /** Upstream OVR fallback when the player row has not been hydrated yet. */
  ovr?: number;
};

export type DraftStatus = "upcoming" | "active" | "ended";

export type DraftConfig = {
  slug: string;
  /** Upstream slug on vn.fcmhub.com/drafts (with trailing short id) when synced. */
  sourceSlug?: string;
  programId: string;
  titleEn: string;
  titleVi: string;
  /** ISO-8601 UTC start timestamp. */
  startsAt: string;
  /** ISO-8601 UTC end timestamp. */
  endsAt: string;
  /** Upstream background poster URL (e.g. vn.fcmhub.com/media/poster/...). */
  backgroundUrl?: string;
  /** Optional dark accent hex color paired with the background artwork. */
  themeColor?: string;
  poolA: readonly DraftPoolAEntry[];
};

export type HydratedDraftCard = {
  slug: string;
  programId: string;
  programLogo?: string;
  /** Same-origin proxied background image URL for this draft. */
  backgroundImage?: string;
  /** Optional dark accent hex color paired with the background artwork. */
  themeColor?: string;
  titleEn: string;
  titleVi: string;
  startsAt: string;
  endsAt: string;
  status: DraftStatus;
  poolAPlayers: PlayerSummary[];
};

/** Active drafts within 48 hours of expiring display the "Ending soon" countdown highlight. */
export const ENDING_SOON_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

export function draftStatusAt(
  draft: Pick<DraftConfig, "startsAt" | "endsAt">,
  nowMs = Date.now(),
): DraftStatus {
  const start = Date.parse(draft.startsAt);
  const end = Date.parse(draft.endsAt);
  if (nowMs >= end) return "ended";
  if (nowMs < start) return "upcoming";
  return "active";
}

const STATUS_ORDER: Record<DraftStatus, number> = {
  upcoming: 0,
  active: 1,
  ended: 2,
};

/**
 * Deterministic comparator ordering drafts into 3 strict groups:
 *   1. Upcoming (`startsAt` asc — next-opening first, e.g. B -> C -> D)
 *   2. Active (`startsAt` desc, then `endsAt` asc — newest weekly cycle first, expiring soonest last)
 *   3. Ended (`endsAt` desc, then `startsAt` desc — most recently ended first)
 */
export function compareDraftsAt<
  T extends Pick<DraftConfig, "slug" | "startsAt" | "endsAt">,
>(a: T, b: T, nowMs = Date.now()): number {
  const statusA = draftStatusAt(a, nowMs);
  const statusB = draftStatusAt(b, nowMs);
  const groupDiff = STATUS_ORDER[statusA] - STATUS_ORDER[statusB];
  if (groupDiff !== 0) return groupDiff;

  const startA = Date.parse(a.startsAt);
  const startB = Date.parse(b.startsAt);
  const endA = Date.parse(a.endsAt);
  const endB = Date.parse(b.endsAt);

  if (statusA === "upcoming") {
    if (startA !== startB) return startA - startB;
    if (endA !== endB) return endA - endB;
    return a.slug.localeCompare(b.slug);
  }

  if (statusA === "active") {
    if (startB !== startA) return startB - startA;
    if (endA !== endB) return endA - endB;
    return a.slug.localeCompare(b.slug);
  }

  // ended
  if (endB !== endA) return endB - endA;
  if (startB !== startA) return startB - startA;
  return a.slug.localeCompare(b.slug);
}

/**
 * Sort all drafts (Upcoming -> Active -> Ended) for `/drafts`.
 */
export function sortDraftsForDisplay<
  T extends Pick<DraftConfig, "slug" | "startsAt" | "endsAt">,
>(catalog: readonly T[], nowMs = Date.now()): T[] {
  return [...catalog].sort((a, b) => compareDraftsAt(a, b, nowMs));
}

export function isDraftEndingSoonAt(
  draft: Pick<DraftConfig, "startsAt" | "endsAt">,
  nowMs = Date.now(),
): boolean {
  const start = Date.parse(draft.startsAt);
  const end = Date.parse(draft.endsAt);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    nowMs >= start &&
    nowMs < end &&
    end - nowMs <= ENDING_SOON_WINDOW_MS
  );
}

export type PartitionedPoolA = {
  /** Highest-OVR card(s) in Pool A — always 100% visible as the spotlight centerpiece(s). */
  headlinePlayers: PlayerSummary[];
  /** Remaining lower-OVR Pool A cards — shown in the slow marquee + "Show all" grid. */
  subPlayers: PlayerSummary[];
  headlineOvr: number | null;
};

/**
 * Partition Pool A players into highest-OVR headline star(s) and lower-OVR Pool A
 * cards, sorted descending by rating while preserving original catalog order on ties.
 */
export function partitionPoolAPlayers(
  players: readonly PlayerSummary[],
): PartitionedPoolA {
  if (players.length === 0) {
    return { headlinePlayers: [], subPlayers: [], headlineOvr: null };
  }
  const sorted = [...players].sort((a, b) => b.rating - a.rating);
  const headlineOvr = sorted[0]!.rating;
  const headlinePlayers: PlayerSummary[] = [];
  const subPlayers: PlayerSummary[] = [];
  for (const player of sorted) {
    if (player.rating === headlineOvr) {
      headlinePlayers.push(player);
    } else {
      subPlayers.push(player);
    }
  }
  return { headlinePlayers, subPlayers, headlineOvr };
}
