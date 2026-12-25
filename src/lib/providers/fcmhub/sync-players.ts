import { and, desc, eq, gte, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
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

export type SkillTreeTemplates = Map<string, SkillNode[]>;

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
 * Load IDs of players that were manually edited/created by an admin so FCMHub
 * bulk syncs never overwrite custom admin overrides.
 */
export async function loadManuallyEditedPlayerIds(
  db: PostgresDatabase,
): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ playerId: vnOvrAuditLogs.playerId })
    .from(vnOvrAuditLogs)
    .where(inArray(vnOvrAuditLogs.action, [...MANUAL_ADMIN_ACTIONS]));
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
};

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
  };
  if (cards.length === 0) {
    return result;
  }

  const ids = cards.map((card) => card.player.id);
  const existingRows = await db
    .select({
      id: players.id,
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

    let skillsToUse = card.player.skills;
    if (
      skillsToUse.length === 0 &&
      (!existing || existing.skills.length === 0) &&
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
      !options.forceUpdateExisting &&
      !cardValuesChanged(existing, card, skillsToUse.length)
    ) {
      result.unchanged += 1;
      continue;
    }

    const relatedFromBatch = card.footballerId
      ? (idsByFootballer.get(card.footballerId) ?? []).filter((other) => other !== id)
      : [];

    const playerToWrite = {
      ...card.player,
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
      eventProgramId: card.eventProgramId,
      allowLockedOverwrite: clearingAutoOffsetLock,
      vnLockedAt: clearingAutoOffsetLock ? null : undefined,
    });

    if (existing) {
      result.updated += 1;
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
      slug: players.slug,
      skills: players.skills,
      relatedCardIds: players.relatedCardIds,
      availableImageKinds: players.availableImageKinds,
      addedAt: players.addedAt,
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

      const loopAssets = rzAssets.filter((asset) =>
        isPlayerLoopImageKind(asset.kind),
      );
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
