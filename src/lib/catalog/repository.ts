import type {
  Player,
  PlayerAssetRow,
  PlayerId,
  PlayerImageKind,
  PlayerSeed,
  PlayerSummary,
} from "@/lib/domain/player";
import type { PlayerListQuery, PlayerListResult } from "@/lib/domain/query";

export type IngestJobKind = "discovery" | "refresh";

export type IngestJobStatus =
  | "pending"
  | "in_progress"
  | "succeeded"
  | "failed"
  | "skipped";

export type IngestJob = {
  id: number;
  playerId: PlayerId;
  slug?: string;
  kind: IngestJobKind;
  status: IngestJobStatus;
  attempts: number;
  lastError?: string;
  claimedAt?: number;
  completedAt?: number;
  nextAttemptAt: number;
  createdAt: number;
};

export type StalePlayerCriteria = {
  olderThanFetchedAt?: number;
  parseVersionBelow?: number;
};

export type PlayerIndexRow = {
  id: PlayerId;
  slug: string;
  addedAt?: number;
  programId?: string;
};

export type UpsertPlayerOptions = {
  /**
   * Required when intentionally updating an existing VN-locked player (e.g.
   * custom VN card edits). Normal RenderZ sync/enrichment calls leave this
   * false so `vn_locked_at` rows are never overwritten back to Global values.
   */
  allowLockedOverwrite?: boolean;
  /** Optional `vn_locked_at` value applied atomically with the upsert. */
  vnLockedAt?: number | null;
  /** Optional `archived_at` value applied atomically with the upsert. */
  archivedAt?: number | null;
  /**
   * True when the player payload already carries authoritative FC Mobile VN
   * OVR & stats (e.g. synced from vn.fcmhub.com). Skips per-program Global->VN
   * OVR offset rules and preserves existing skills, relatedCardIds, addedAt,
   * and LOOP/skill assets stored in Postgres.
   */
  nativeVnSource?: boolean;
  /**
   * With `nativeVnSource`: the stored row belonged to a different player
   * (EA reused the numeric card ID between Global and VN). Do NOT carry over
   * skills, relatedCardIds, or LOOP/skill assets from the old player.
   */
  discardStaleEnrichments?: boolean;
  /** Explicit event program id for cross-event Icon/Hero/Classic cards. */
  eventProgramId?: string;
};

export interface PlayerCatalog {
  list(query: PlayerListQuery): Promise<PlayerListResult>;
  /** Summaries in the requested id order. Missing ids are omitted. */
  listByIds(ids: readonly string[]): Promise<PlayerSummary[]>;
  listPlayerIndex(): Promise<PlayerIndexRow[]>;
  getById(id: string): Promise<Player | null>;
  exists(id: string): Promise<boolean>;
  isSkipped(id: string): Promise<boolean>;
  upsertDiscovered(seed: PlayerSeed): Promise<void>;
  upsertPlayer(
    player: Player,
    assets: PlayerAssetRow[],
    options?: UpsertPlayerOptions,
  ): Promise<void>;
  deletePlayer(id: string): Promise<void>;
  recordSkipped(
    playerId: string,
    slug?: string,
    reason?: string,
    now?: number,
  ): Promise<void>;
  getAsset(playerId: string, kind: PlayerImageKind): Promise<PlayerAssetRow | null>;
  findSharedIconAsset(kind: PlayerImageKind): Promise<PlayerAssetRow | null>;
  enqueueDiscovery(playerId: string, slug?: string, now?: number): Promise<IngestJob>;
  enqueueRefresh(playerId: string, slug?: string, now?: number): Promise<IngestJob>;
  claimNext(
    limit: number,
    now?: number,
    leaseMs?: number,
    kind?: IngestJobKind,
  ): Promise<IngestJob[]>;
  markSucceeded(jobId: number, now?: number): Promise<void>;
  markFailed(
    jobId: number,
    error: string,
    nextAttemptAt: number,
    now?: number,
  ): Promise<void>;
  markRetry(
    jobId: number,
    error: string,
    nextAttemptAt: number,
    now?: number,
  ): Promise<void>;
  skipDiscoveryJobsByPlayerIds(
    entries: Array<{ id: string; slug?: string }>,
    reason: string,
    now?: number,
  ): Promise<number>;
  /** Drop skipped rows so a later discovery enqueue can fetch these ids again. */
  clearSkipped(playerIds: readonly string[]): Promise<number>;
  listStalePlayerIds(criteria: StalePlayerCriteria): Promise<PlayerId[]>;
}
