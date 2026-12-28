import { and, desc, eq, gte, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";
import {
  ingestJobs,
  playerAssets,
  players,
  vnOvrAuditLogs,
} from "@/db/postgres-schema";
import { BASE_PROGRAM_GOLD, BASE_PROGRAM_SILVER } from "@/lib/catalog/base-cards";
import type { PlayerCatalog } from "@/lib/catalog/repository";
import { isDeclinedSyncProgram } from "@/lib/catalog/sync-programs";
import {
  isPlayerLoopImageKind,
  playerAssetRowSchema,
  type PlayerAssetRow,
  type SkillNode,
} from "@/lib/domain/player";
import { UpstreamHttpError } from "@/lib/http/errors";
import type { FcmhubParsedCard } from "@/lib/providers/fcmhub/player-parser";
import type { PlayerDataSource } from "@/lib/providers/types";

const MANUAL_ADMIN_ACTIONS = [
  "player_patch",
  "custom_player",
  "cli_override",
] as const;

export const RENDERZ_ENRICH_SKIP_REASON = "renderz_loop_skill_checked";
const RENDERZ_ENRICH_WINDOW_MS = 21 * 24 * 60 * 60 * 1000;
const DEFAULT_RENDERZ_ENRICH_LIMIT = 80;
const HISTORICAL_PROGRAM_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const HISTORICAL_ID_GAP = 500;

export type SkillTreeTemplates = Map<string, SkillNode[]>;

/**
 * Determine `addedAt` when inserting a newly discovered FCMHub card (FCMHub
 * listing data does not expose an EA release timestamp).
 *
 * - Brand-new events and active events (< 14 days old) use `fetchedAt` so new
 *   drops appear at the top of `/players`.
 * - Ended/historical events (> 14 days old) inherit their program's existing
 *   release timestamp so backfilled old cards (e.g. VN-exclusive Champions 26
 *   or Numero 26 cards) never jump above current events.
 * - Unseen old programs whose numeric card ID sits far below the current max
 *   ID in the same prefix inherit their nearest lower-ID neighbor's `addedAt`.
 */
export function resolveFcmhubInsertedAddedAt(params: {
  fetchedAt: number;
  programLatestAddedAt?: number;
  nearestLowerIdAddedAt?: number;
  maxIdInPrefix?: number;
  cardNumericId?: number;
  preferExistingProgramDate?: boolean;
}): number {
  const {
    fetchedAt,
    programLatestAddedAt,
    nearestLowerIdAddedAt,
    maxIdInPrefix,
    cardNumericId,
    preferExistingProgramDate,
  } = params;

  if (
    programLatestAddedAt !== undefined &&
    (preferExistingProgramDate ||
      fetchedAt - programLatestAddedAt > HISTORICAL_PROGRAM_AGE_MS)
  ) {
    return programLatestAddedAt;
  }

  if (
    programLatestAddedAt === undefined &&
    nearestLowerIdAddedAt !== undefined &&
    maxIdInPrefix !== undefined &&
    cardNumericId !== undefined &&
    maxIdInPrefix - cardNumericId >= HISTORICAL_ID_GAP
  ) {
    return nearestLowerIdAddedAt;
  }

  return fetchedAt;
}

async function resolveHistoricalAddedAtHints(
  db: PostgresDatabase,
  newCards: readonly FcmhubParsedCard[],
): Promise<{
  programLatestAddedAt: Map<string, number>;
  maxIdByPrefix: Map<string, number>;
  nearestLowerAddedAtById: Map<string, number>;
}> {
  const programLatestAddedAt = new Map<string, number>();
  const maxIdByPrefix = new Map<string, number>();
  const nearestLowerAddedAtById = new Map<string, number>();
  if (newCards.length === 0) {
    return { programLatestAddedAt, maxIdByPrefix, nearestLowerAddedAtById };
  }

  const programKeys = [
    ...new Set(
      newCards
        .map((c) => c.eventProgramId ?? c.player.programId)
        .filter((k): k is string => Boolean(k)),
    ),
  ];

  if (programKeys.length > 0) {
    const keyList = sql.join(
      programKeys.map((key) => sql`${key}`),
      sql`, `,
    );
    const progRows = await db.execute<{ prog: string; median_added: string | number | null }>(sql`
      select
        coalesce(${players.eventProgramId}, ${players.programId}) as prog,
        percentile_disc(0.5) within group (order by ${players.addedAt}) as median_added
      from ${players}
      where ${isNull(players.archivedAt)}
        and ${players.addedAt} is not null
        and coalesce(${players.eventProgramId}, ${players.programId}) in (${keyList})
      group by 1
    `);
    for (const row of progRows.rows) {
      if (row.prog && row.median_added != null) {
        const ts = Number(row.median_added);
        if (Number.isFinite(ts) && ts > 0) {
          programLatestAddedAt.set(row.prog, ts);
        }
      }
    }
  }

  // Only inspect ID-prefix neighbors for cards whose event program is unseen.
  const unseenProgramCards = newCards.filter((card) => {
    const key = card.eventProgramId ?? card.player.programId;
    return !key || !programLatestAddedAt.has(key);
  });
  if (unseenProgramCards.length === 0) {
    return { programLatestAddedAt, maxIdByPrefix, nearestLowerAddedAtById };
  }

  const prefixes = [
    ...new Set(
      unseenProgramCards
        .map((c) => (c.player.id.length >= 8 ? c.player.id.slice(0, 3) : undefined))
        .filter((p): p is string => Boolean(p)),
    ),
  ];

  for (const prefix of prefixes) {
    const minPrefixId = `${prefix}${"0".repeat(5)}`;
    const maxPrefixId = `${prefix}${"9".repeat(5)}`;
    const maxRow = await db.execute<{ max_id: string | null }>(sql`
      select max(${players.id}) as max_id
      from ${players}
      where ${isNull(players.archivedAt)}
        and length(${players.id}) = 8
        and ${players.id} >= ${minPrefixId}
        and ${players.id} <= ${maxPrefixId}
    `);
    const maxIdNum = maxRow.rows[0]?.max_id ? Number(maxRow.rows[0].max_id) : NaN;
    if (Number.isFinite(maxIdNum)) {
      maxIdByPrefix.set(prefix, maxIdNum);
    }
  }

  for (const card of unseenProgramCards) {
    const id = card.player.id;
    if (id.length !== 8) continue;
    const prefix = id.slice(0, 3);
    const maxInPrefix = maxIdByPrefix.get(prefix);
    const numericId = Number(id);
    if (
      maxInPrefix === undefined ||
      !Number.isFinite(numericId) ||
      maxInPrefix - numericId < HISTORICAL_ID_GAP
    ) {
      continue;
    }
    const minPrefixId = `${prefix}00000`;
    const neighbor = await db.execute<{ added_at: string | number | null }>(sql`
      select ${players.addedAt} as added_at
      from ${players}
      where ${isNull(players.archivedAt)}
        and length(${players.id}) = 8
        and ${players.id} >= ${minPrefixId}
        and ${players.id} <= ${id}
        and ${players.addedAt} is not null
      order by ${players.id} desc
      limit 1
    `);
    const ts = neighbor.rows[0]?.added_at != null ? Number(neighbor.rows[0].added_at) : NaN;
    if (Number.isFinite(ts) && ts > 0) {
      nearestLowerAddedAtById.set(id, ts);
    }
  }

  return { programLatestAddedAt, maxIdByPrefix, nearestLowerAddedAtById };
}

/** Clone a learned skill tree template and apply the target card's alt positions. */
export function instantiateSkillTreeTemplate(
  template: readonly SkillNode[],
  altPositions: readonly string[],
): SkillNode[] {
  return template.map((node, index) => ({
    ...node,
    levels: node.levels?.map((lvl) => ({
      level: lvl.level,
      abilityModifiers: { ...lvl.abilityModifiers },
      // Primary skill (index 0) never unlocks alt positions; secondary skills unlock card altPositions.
      unlockedPositions: index === 0 ? [] : [...altPositions],
    })),
    requirement: node.requirement ? { ...node.requirement } : node.requirement,
  }));
}

/**
 * Load IDs of players that are currently locked after a manual admin edit/create
 * so FCMHub bulk syncs never overwrite active custom admin overrides, while
 * unlocking a player in `/admin` immediately allows normal FCMHub sync again.
 */
export async function loadManuallyEditedPlayerIds(
  db: PostgresDatabase,
): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ playerId: vnOvrAuditLogs.playerId })
    .from(vnOvrAuditLogs)
    .innerJoin(players, eq(players.id, vnOvrAuditLogs.playerId))
    .where(
      and(
        inArray(vnOvrAuditLogs.action, [...MANUAL_ADMIN_ACTIONS]),
        isNotNull(players.vnLockedAt),
      ),
    );
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.playerId) {
      ids.add(row.playerId);
    }
  }
  return ids;
}

export type UpsertFcmhubBatchResult = {
  inserted: number;
  updated: number;
  skippedManual: number;
  skippedDeclined: number;
  unchanged: number;
  insertedIds: string[];
  upsertedIds: string[];
  /**
   * Existing IDs that now belong to a different player (EA reused the card ID
   * between Global/RenderZ and VN/FCMHub). Their R2 art must be overwritten.
   */
  replacedArtIds: string[];
};

function identityTokens(...values: Array<string | null | undefined>): Set<string> {
  const tokens = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    const normalized = value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    for (const token of normalized.split(/[^a-z0-9]+/)) {
      if (token.length >= 3) tokens.add(token);
    }
  }
  return tokens;
}

/**
 * True when two name/slug pairs plausibly describe the same footballer.
 * Tolerates diacritics, full vs. common names ("Kaká" vs "Ricardo Izecson dos
 * Santos Leite" with slug "kaka"), and RenderZ's mangled ASCII slugs. Returns
 * true when either side has no usable tokens (unknown -> assume same).
 */
export function isSamePlayerIdentity(
  a: { name?: string | null; slug?: string | null },
  b: { name?: string | null; slug?: string | null },
): boolean {
  const left = identityTokens(a.name, a.slug);
  const right = identityTokens(b.name, b.slug);
  if (left.size === 0 || right.size === 0) return true;
  for (const token of left) {
    if (right.has(token)) return true;
    for (const other of right) {
      // RenderZ strips non-ASCII letters: "ribéry" -> "rib-ry", "pelé" -> "pel".
      if (token.length >= 4 && other.length >= 4 && (token.startsWith(other) || other.startsWith(token))) {
        return true;
      }
    }
  }
  return false;
}

function cardValuesChanged(
  existing: {
    rating: number;
    position: string | null;
    programId: string | null;
    programName: string | null;
    eventProgramId: string | null;
    auctionable: boolean | null;
    starSigningsBuy: number | null;
    starSigningsSell: number | null;
    totalStats: number | null;
    vnLockedAt: number | null;
    vnBaseRating: number | null;
    playStyles: unknown[];
    traits: unknown[];
    skills: unknown[];
  },
  card: FcmhubParsedCard,
  resolvedSkillsCount: number,
): boolean {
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
  if (existing.playStyles.length !== p.playStyles.length) return true;
  if (existing.traits.length !== p.traits.length) return true;
  if (existing.skills.length === 0 && resolvedSkillsCount > 0) return true;
  // Upgrade cards that were previously only RenderZ auto-offset to native VN data.
  if (existing.vnLockedAt !== null && existing.vnBaseRating !== null) return true;
  return false;
}

/**
 * Upsert a batch of parsed FCMHub VN cards into Postgres, learning & applying
 * `skillTreeId` templates from already-enriched cards in the DB and protecting
 * individually edited `/admin` cards.
 */
export async function upsertFcmhubCardBatch(
  db: PostgresDatabase,
  catalog: PlayerCatalog,
  cards: readonly FcmhubParsedCard[],
  options: {
    manuallyEditedIds: ReadonlySet<string>;
    skillTreeTemplates: SkillTreeTemplates;
    forceUpdateExisting?: boolean;
  },
): Promise<UpsertFcmhubBatchResult> {
  const result: UpsertFcmhubBatchResult = {
    inserted: 0,
    updated: 0,
    skippedManual: 0,
    skippedDeclined: 0,
    unchanged: 0,
    insertedIds: [],
    upsertedIds: [],
    replacedArtIds: [],
  };
  if (cards.length === 0) {
    return result;
  }

  const ids = cards.map((card) => card.player.id);
  const existingRows = await db
    .select({
      id: players.id,
      name: players.name,
      slug: players.slug,
      rating: players.rating,
      position: players.position,
      programId: players.programId,
      programName: players.programName,
      eventProgramId: players.eventProgramId,
      auctionable: players.auctionable,
      starSigningsBuy: players.starSigningsBuy,
      starSigningsSell: players.starSigningsSell,
      totalStats: players.totalStats,
      vnLockedAt: players.vnLockedAt,
      vnBaseRating: players.vnBaseRating,
      playStyles: players.playStyles,
      traits: players.traits,
      skills: players.skills,
    })
    .from(players)
    .where(inArray(players.id, ids));
  const existingById = new Map(existingRows.map((row) => [row.id, row]));

  // Learn skillTreeId -> SkillNode[] templates from any existing cards in this batch.
  for (const card of cards) {
    if (!card.skillTreeId || options.skillTreeTemplates.has(card.skillTreeId)) {
      continue;
    }
    const existing = existingById.get(card.player.id);
    if (existing && existing.skills.length > 0) {
      options.skillTreeTemplates.set(card.skillTreeId, existing.skills);
    }
  }

  // Group sibling/related cards by EA footballerId inside this batch.
  const idsByFootballer = new Map<string, string[]>();
  for (const card of cards) {
    if (!card.footballerId) continue;
    const list = idsByFootballer.get(card.footballerId) ?? [];
    list.push(card.player.id);
    idsByFootballer.set(card.footballerId, list);
  }

  const brandNewCards = cards.filter((card) => !existingById.has(card.player.id));
  const addedAtHints = await resolveHistoricalAddedAtHints(db, brandNewCards);

  for (const card of cards) {
    const id = card.player.id;
    if (
      isDeclinedSyncProgram(card.player.programId) ||
      isDeclinedSyncProgram(card.eventProgramId)
    ) {
      result.skippedDeclined += 1;
      continue;
    }

    if (options.manuallyEditedIds.has(id)) {
      result.skippedManual += 1;
      continue;
    }

    const existing = existingById.get(id);
    const isCustomLocked =
      existing !== undefined &&
      existing.vnLockedAt !== null &&
      existing.vnBaseRating === null;
    if (isCustomLocked) {
      result.skippedManual += 1;
      continue;
    }

    const identityChanged =
      existing !== undefined &&
      !isSamePlayerIdentity(existing, card.player);
    const existingEffectiveProgram =
      existing?.eventProgramId ?? existing?.programId ?? undefined;
    const nextEffectiveProgram =
      card.eventProgramId ?? card.player.programId ?? undefined;
    const programChanged =
      existing !== undefined &&
      existingEffectiveProgram !== undefined &&
      nextEffectiveProgram !== undefined &&
      existingEffectiveProgram !== nextEffectiveProgram;
    const artChanged = identityChanged || programChanged;

    let skillsToUse = card.player.skills;
    if (
      skillsToUse.length === 0 &&
      (!existing || existing.skills.length === 0 || identityChanged) &&
      card.skillTreeId
    ) {
      const template = options.skillTreeTemplates.get(card.skillTreeId);
      if (template && template.length > 0) {
        skillsToUse = instantiateSkillTreeTemplate(
          template,
          card.player.altPositions,
        );
      }
    }

    if (
      existing &&
      !identityChanged &&
      !options.forceUpdateExisting &&
      !cardValuesChanged(existing, card, skillsToUse.length)
    ) {
      result.unchanged += 1;
      continue;
    }

    if (identityChanged) {
      console.warn(
        `[fcmhub] card id ${id} reused for a different player: "${existing?.name}" -> "${card.player.name}"; replacing art and dropping stale enrichments`,
      );
    }

    const relatedFromBatch = card.footballerId
      ? (idsByFootballer.get(card.footballerId) ?? []).filter((other) => other !== id)
      : [];

    const programKey = card.eventProgramId ?? card.player.programId;
    const resolvedAddedAt = existing
      ? card.player.addedAt
      : resolveFcmhubInsertedAddedAt({
          fetchedAt: card.player.addedAt ?? card.player.fetchedAt,
          programLatestAddedAt: programKey
            ? addedAtHints.programLatestAddedAt.get(programKey)
            : undefined,
          nearestLowerIdAddedAt: addedAtHints.nearestLowerAddedAtById.get(id),
          maxIdInPrefix:
            id.length === 8 ? addedAtHints.maxIdByPrefix.get(id.slice(0, 3)) : undefined,
          cardNumericId: Number(id),
        });

    const playerToWrite = {
      ...card.player,
      addedAt: resolvedAddedAt,
      skills: skillsToUse,
      relatedCardIds:
        card.player.relatedCardIds.length > 0
          ? card.player.relatedCardIds
          : (relatedFromBatch as typeof card.player.relatedCardIds),
    };

    const clearingAutoOffsetLock =
      existing !== undefined &&
      existing.vnLockedAt !== null &&
      existing.vnBaseRating !== null;

    await catalog.upsertPlayer(playerToWrite, card.assets, {
      nativeVnSource: true,
      discardStaleEnrichments: artChanged,
      eventProgramId: card.eventProgramId,
      allowLockedOverwrite: true,
      vnLockedAt: clearingAutoOffsetLock ? null : undefined,
    });

    if (existing) {
      result.updated += 1;
      if (artChanged) {
        result.replacedArtIds.push(id);
      }
    } else {
      result.inserted += 1;
      result.insertedIds.push(id);
    }
    result.upsertedIds.push(id);
  }

  return result;
}

export type SecondaryRenderzEnrichResult = {
  checked: number;
  enriched: number;
  loopsAdded: number;
  skillsAdded: number;
  skipped404: number;
  failed: number;
};

/**
 * Lightweight secondary enrichment from RenderZ for recent promo cards synced
 * from FCMHub: fills ONLY `skills` (when missing), animated `loop-f*` sprite
 * assets, `skill-*` icon assets, `relatedCardIds` (when missing), and exact
 * `addedAt`. Never overwrites FCMHub VN OVR, stats, traits, playstyles, or prices.
 */
export async function enrichRecentCardsLoopAndSkillsFromRenderz(
  db: PostgresDatabase,
  source: PlayerDataSource,
  options: {
    startedAt: number;
    deadline: number;
    limit?: number;
    priorityIds?: readonly string[];
    onProgress?: (message: string) => void;
    afterSlice?: (since: number) => Promise<void>;
  },
): Promise<SecondaryRenderzEnrichResult> {
  const summary: SecondaryRenderzEnrichResult = {
    checked: 0,
    enriched: 0,
    loopsAdded: 0,
    skillsAdded: 0,
    skipped404: 0,
    failed: 0,
  };
  if (Date.now() >= options.deadline) {
    return summary;
  }

  const limit = options.limit ?? DEFAULT_RENDERZ_ENRICH_LIMIT;
  const cutoff = options.startedAt - RENDERZ_ENRICH_WINDOW_MS;

  const alreadyCheckedRows = await db
    .select({ playerId: ingestJobs.playerId })
    .from(ingestJobs)
    .where(
      and(
        eq(ingestJobs.kind, "refresh"),
        eq(ingestJobs.status, "skipped"),
        eq(ingestJobs.lastError, RENDERZ_ENRICH_SKIP_REASON),
      ),
    );
  const alreadyChecked = new Set(alreadyCheckedRows.map((row) => row.playerId));

  const recentRows = await db
    .select({
      id: players.id,
      name: players.name,
      slug: players.slug,
      programId: players.programId,
      eventProgramId: players.eventProgramId,
      skills: players.skills,
      relatedCardIds: players.relatedCardIds,
      availableImageKinds: players.availableImageKinds,
      addedAt: players.addedAt,
      discoveredAt: players.discoveredAt,
      fetchedAt: players.fetchedAt,
    })
    .from(players)
    .where(
      and(
        isNull(players.archivedAt),
        or(
          gte(players.addedAt, cutoff),
          gte(players.discoveredAt, cutoff),
          options.priorityIds && options.priorityIds.length > 0
            ? inArray(players.id, [...options.priorityIds])
            : sql`false`,
        ),
        or(
          isNull(players.programId),
          notInArray(players.programId, [BASE_PROGRAM_GOLD, BASE_PROGRAM_SILVER]),
        ),
      ),
    )
    .orderBy(desc(players.rating), desc(players.discoveredAt))
    .limit(limit * 4);

  const candidates = recentRows
    .filter((row) => {
      if (alreadyChecked.has(row.id)) return false;
      const hasLoop = row.availableImageKinds.some((kind) =>
        isPlayerLoopImageKind(kind),
      );
      const hasSkills = row.skills.length > 0;
      return !hasLoop || !hasSkills;
    })
    .slice(0, limit);

  if (candidates.length === 0) {
    return summary;
  }

  const recordChecked = async (id: string, slug: string) => {
    const now = Date.now();
    await db.insert(ingestJobs).values({
      playerId: id,
      slug,
      kind: "refresh",
      status: "skipped",
      attempts: 1,
      lastError: RENDERZ_ENRICH_SKIP_REASON,
      claimedAt: now,
      completedAt: now,
      nextAttemptAt: now,
      createdAt: now,
    });
  };

  let sliceStart = Date.now();
  for (const candidate of candidates) {
    if (Date.now() >= options.deadline) {
      break;
    }
    summary.checked += 1;
    try {
      const { player: rzPlayer, assets: rzAssets } = await source.getPlayer(
        candidate.id,
        candidate.slug || undefined,
      );

      // Guard against Global-vs-VN ID collisions: RenderZ ignores the slug and
      // may return a completely different player for the same numeric card ID.
      if (!isSamePlayerIdentity(candidate, rzPlayer)) {
        summary.skipped404 += 1;
        await recordChecked(candidate.id, candidate.slug);
        options.onProgress?.(
          `renderz secondary skipped (id collision ${candidate.id}: vn="${candidate.name}" vs rz="${rzPlayer.name}")`,
        );
        continue;
      }

      const sameProgram =
        !candidate.programId ||
        !rzPlayer.programId ||
        candidate.programId === rzPlayer.programId ||
        candidate.eventProgramId === rzPlayer.programId;

      const loopAssets = sameProgram
        ? rzAssets.filter((asset) => isPlayerLoopImageKind(asset.kind))
        : [];
      const skillIconAssets = rzAssets.filter((asset) =>
        asset.kind.startsWith("skill-"),
      );
      const extraAssets: PlayerAssetRow[] = [...loopAssets, ...skillIconAssets];

      const needsSkills =
        candidate.skills.length === 0 && rzPlayer.skills.length > 0;
      const needsRelated =
        candidate.relatedCardIds.length === 0 &&
        rzPlayer.relatedCardIds.length > 0;
      const existingLoop = candidate.availableImageKinds.some((k) =>
        isPlayerLoopImageKind(k),
      );
      const newLoopKinds = loopAssets
        .map((a) => a.kind)
        .filter(
          (k): k is (typeof candidate.availableImageKinds)[number] =>
            isPlayerLoopImageKind(k),
        );
      const needsLoop = !existingLoop && newLoopKinds.length > 0;
      const needsAddedAt =
        rzPlayer.addedAt !== undefined &&
        (candidate.addedAt === null ||
          Math.abs(candidate.addedAt - candidate.discoveredAt) < 5_000 ||
          Math.abs(candidate.addedAt - candidate.fetchedAt) < 5_000);

      if (needsSkills || needsRelated || needsLoop || needsAddedAt || extraAssets.length > 0) {
        const now = Date.now();
        const mergedKinds = [
          ...new Set([...candidate.availableImageKinds, ...newLoopKinds]),
        ];

        await db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT set_config('app.allow_vn_locked_write', 'on', true)`,
          );
          await tx.execute(
            sql`SELECT set_config('app.skip_vn_program_rule', 'on', true)`,
          );

          await tx
            .update(players)
            .set({
              ...(needsSkills ? { skills: rzPlayer.skills } : {}),
              ...(needsRelated ? { relatedCardIds: rzPlayer.relatedCardIds } : {}),
              ...(needsLoop ? { availableImageKinds: mergedKinds } : {}),
              ...(needsAddedAt && rzPlayer.addedAt !== undefined
                ? { addedAt: rzPlayer.addedAt }
                : {}),
              fetchedAt: now,
            })
            .where(eq(players.id, candidate.id));

          for (const rawAsset of extraAssets) {
            const parsedAsset = playerAssetRowSchema.parse(rawAsset);
            await tx
              .insert(playerAssets)
              .values({
                playerId: parsedAsset.playerId,
                kind: parsedAsset.kind,
                upstreamUrl: parsedAsset.upstreamUrl,
                fetchedAt: now,
              })
              .onConflictDoUpdate({
                target: [playerAssets.playerId, playerAssets.kind],
                set: {
                  upstreamUrl: parsedAsset.upstreamUrl,
                  fetchedAt: now,
                },
              });
          }
        });

        summary.enriched += 1;
        if (needsLoop) summary.loopsAdded += 1;
        if (needsSkills) summary.skillsAdded += 1;
        options.onProgress?.(
          `renderz secondary enriched ${candidate.id} loop=${needsLoop} skills=${needsSkills}`,
        );
      }

      // Mark checked so cards without LOOP animation on RenderZ aren't retried every night.
      await recordChecked(candidate.id, candidate.slug);

      if (summary.checked % 15 === 0) {
        await options.afterSlice?.(sliceStart);
        sliceStart = Date.now();
      }
    } catch (error) {
      if (error instanceof UpstreamHttpError && error.upstreamStatus === 404) {
        summary.skipped404 += 1;
        try {
          await recordChecked(candidate.id, candidate.slug);
        } catch (recordError) {
          const msg =
            recordError instanceof Error ? recordError.message : String(recordError);
          options.onProgress?.(`renderz secondary recordChecked warning ${candidate.id}: ${msg}`);
        }
        options.onProgress?.(`renderz secondary 404 (VN-exclusive) ${candidate.id}`);
        continue;
      }
      summary.failed += 1;
      const msg = error instanceof Error ? error.message : String(error);
      options.onProgress?.(`renderz secondary warning ${candidate.id}: ${msg}`);
    }
  }

  await options.afterSlice?.(sliceStart);
  return summary;
}
