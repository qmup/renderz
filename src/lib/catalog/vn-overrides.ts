import JSON5 from "json5";
import { z } from "zod";
import {
  PLAYER_ID_PATTERN,
  playerIdSchema,
  playerTraitSchema,
  playStyleSchema,
  sortPlayStylesByLevelDesc,
  type AvailableImageKind,
  type Player,
  type PlayerStat,
  type PlayerTrait,
  type PlayStyle,
} from "@/lib/domain/player";
import { STAT_LABELS } from "@/lib/stats";

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const statOverridesSchema = z.record(
  z.string().min(1),
  z.number().int().min(1).max(250),
);
export type StatOverridesMap = z.infer<typeof statOverridesSchema>;

export const playerOverrideEntrySchema = z.object({
  rating: z.number().int().min(1).max(200).optional(),
  position: z.string().min(1).max(8).optional(),
  altPositions: z.array(z.string().min(1).max(8)).optional(),
  auctionable: z.boolean().optional(),
  hidden: z.boolean().optional(),
  programId: z.string().min(1).optional(),
  programName: z.string().min(1).optional(),
  stats: statOverridesSchema.optional(),
  /** Full replacement list of PlayStyles (level 1 = Silver, 2 = Gold). */
  playStyles: z.array(playStyleSchema).optional(),
  /** Full replacement list of Traits. */
  traits: z.array(playerTraitSchema).optional(),
  /** Optional sibling card ID (e.g. tradeable/untradeable pair) to receive the same OVR/stats/playStyles. */
  pairId: z.string().regex(PLAYER_ID_PATTERN).optional(),
});
export type PlayerOverrideEntry = z.infer<typeof playerOverrideEntrySchema>;

export const customPlayerImagesSchema = z.object({
  /** Copy missing R2 card layers (card/background/flag/club/league) from an existing player id. */
  cloneArtFromId: z.string().regex(PLAYER_ID_PATTERN).optional(),
  /** Mode B: single pre-rendered full-card image (PNG/WebP) uploaded as `composite.png`. */
  compositeFile: z.string().min(1).optional(),
  /** Mode A: separated card layers uploaded individually to R2. */
  backgroundFile: z.string().min(1).optional(),
  cardFile: z.string().min(1).optional(),
  flagFile: z.string().min(1).optional(),
  clubFile: z.string().min(1).optional(),
  leagueFile: z.string().min(1).optional(),
});
export type CustomPlayerImages = z.infer<typeof customPlayerImagesSchema>;

export const customPlayerEntrySchema = z.object({
  id: playerIdSchema,
  slug: z.string().min(1),
  /** Existing catalog player id to inherit bio, club/nation/league, skills, traits, and base stats from. */
  cloneFromId: z.string().regex(PLAYER_ID_PATTERN).optional(),
  name: z.string().min(1).optional(),
  cardName: z.string().min(1).optional(),
  rating: z.number().int().min(1).max(200),
  position: z.string().min(1).max(8).optional(),
  altPositions: z.array(z.string().min(1).max(8)).optional(),
  programId: z.string().min(1).optional(),
  programName: z.string().min(1).optional(),
  clubName: z.string().min(1).optional(),
  nationName: z.string().min(1).optional(),
  leagueName: z.string().min(1).optional(),
  auctionable: z.boolean().optional(),
  foot: z.string().min(1).optional(),
  weakFoot: z.string().min(1).optional(),
  skillMovesLevel: z.string().min(1).optional(),
  heightCm: z.number().int().positive().optional(),
  weightKg: z.number().int().positive().optional(),
  workRateAtt: z.string().min(1).optional(),
  workRateDef: z.string().min(1).optional(),
  birthday: z.string().min(1).optional(),
  nameColor: hexColorSchema.optional(),
  ratingColor: hexColorSchema.optional(),
  positionColor: hexColorSchema.optional(),
  stats: statOverridesSchema.optional(),
  playStyles: z.array(playStyleSchema).optional(),
  traits: z.array(playerTraitSchema).optional(),
  images: customPlayerImagesSchema.optional(),
});
export type CustomPlayerEntry = z.infer<typeof customPlayerEntrySchema>;

export const vnOverridesConfigSchema = z.object({
  /** Program-wide OVR offset applied idempotently relative to `vn_base_rating`, e.g. `{ "PROGRAM_RV27": -1 }`. */
  programOvrOffsets: z.record(z.string().min(1), z.number().int().min(-20).max(20)).default({}),
  /** Per-player exact overrides keyed by numeric EA Card ID. */
  playerOverrides: z.record(z.string().regex(PLAYER_ID_PATTERN), playerOverrideEntrySchema).default({}),
  /** Numeric EA Card IDs to soft-archive (`archived_at = now`). */
  hiddenPlayerIds: z.array(z.string().regex(PLAYER_ID_PATTERN)).default([]),
  /** VN-exclusive cards absent from RenderZ (supports `cloneFromId` and 5-layer or `composite` art). */
  customPlayers: z.array(customPlayerEntrySchema).default([]),
});
export type VnOverridesConfig = z.infer<typeof vnOverridesConfigSchema>;

export function parseVnOverridesConfig(rawJson5: string): VnOverridesConfig {
  const parsed = JSON5.parse(rawJson5);
  return vnOverridesConfigSchema.parse(parsed);
}

/** Merge key->value stat overrides into an existing PlayerStat[] array without duplicating keys. */
export function mergeStatOverrides(
  existing: readonly PlayerStat[],
  overrides: StatOverridesMap | undefined,
): PlayerStat[] {
  if (!overrides || Object.keys(overrides).length === 0) {
    return [...existing];
  }
  const byKey = new Map<string, PlayerStat>(existing.map((s) => [s.key, s]));
  for (const [rawKey, value] of Object.entries(overrides)) {
    const key = rawKey.trim().toLowerCase();
    const prev = byKey.get(key);
    byKey.set(key, {
      key,
      value,
      label: prev?.label ?? STAT_LABELS[key] ?? key.toUpperCase(),
    });
  }
  return [...byKey.values()];
}

export function computeTotalStats(stats: readonly PlayerStat[]): number | undefined {
  const sum = stats
    .filter((s) => !s.key.startsWith("avg"))
    .reduce((acc, s) => acc + s.value, 0);
  return sum > 0 ? sum : undefined;
}

/**
 * Idempotently resolve the target VN rating for a player given:
 * - its stored `rating` and original RenderZ `vnBaseRating`
 * - any `programOvrOffsets` matching `programId` or `eventProgramId`
 * - any explicit per-player `playerOverride.rating` (highest precedence).
 */
export function resolveTargetVnRating(params: {
  currentRating: number;
  vnBaseRating: number | null;
  programId: string | null;
  eventProgramId: string | null;
  programOvrOffsets: Readonly<Record<string, number>>;
  explicitRating?: number;
}): { rating: number; vnBaseRating: number } {
  const base = params.vnBaseRating ?? params.currentRating;
  if (params.explicitRating !== undefined) {
    return { rating: params.explicitRating, vnBaseRating: base };
  }
  const offset =
    (params.eventProgramId ? params.programOvrOffsets[params.eventProgramId] : undefined) ??
    (params.programId ? params.programOvrOffsets[params.programId] : undefined);
  if (offset !== undefined) {
    return { rating: Math.max(1, base + offset), vnBaseRating: base };
  }
  return { rating: params.currentRating, vnBaseRating: base };
}

/** Expand `playerOverrides` so entries with `pairId` also apply to the sibling id cleanly. */
export function expandPlayerOverrides(
  config: VnOverridesConfig,
): Map<string, PlayerOverrideEntry> {
  const map = new Map<string, PlayerOverrideEntry>();
  for (const [id, entry] of Object.entries(config.playerOverrides)) {
    map.set(id, entry);
    if (entry.pairId && !config.playerOverrides[entry.pairId]) {
      map.set(entry.pairId, {
        ...entry,
        // Sibling has opposite tradeable flag if auctionable was explicitly overridden
        auctionable:
          entry.auctionable === undefined ? undefined : !entry.auctionable,
        pairId: undefined,
      });
    }
  }
  for (const hiddenId of config.hiddenPlayerIds) {
    const prev = map.get(hiddenId);
    map.set(hiddenId, { ...prev, hidden: true });
  }
  return map;
}

/** Normalize PlayStyles (dedupe by id keeping highest level, sorted gold -> silver). */
export function normalizePlayStyles(styles: readonly PlayStyle[]): PlayStyle[] {
  const byId = new Map<string, PlayStyle>();
  for (const style of styles) {
    const prev = byId.get(style.id);
    if (!prev || (style.level ?? 0) >= (prev.level ?? 0)) {
      byId.set(style.id, {
        ...prev,
        ...style,
      });
    }
  }
  return sortPlayStylesByLevelDesc([...byId.values()]);
}

/** Normalize Traits (dedupe by id preserving order). */
export function normalizeTraits(traits: readonly PlayerTrait[]): PlayerTrait[] {
  const byId = new Map<string, PlayerTrait>();
  for (const trait of traits) {
    const prev = byId.get(trait.id);
    byId.set(trait.id, { ...prev, ...trait });
  }
  return [...byId.values()];
}

/** Build a complete `Player` domain object for a custom VN-only card (optionally cloned from an existing player). */
export function buildCustomVnPlayer(
  entry: CustomPlayerEntry,
  base: Player | null,
  availableImageKinds: AvailableImageKind[],
  now = Date.now(),
): Player {
  const stats = mergeStatOverrides(base?.stats ?? [], entry.stats);
  const name = entry.name ?? base?.name;
  if (!name) {
    throw new Error(
      `Custom player ${entry.id} requires "name" when "cloneFromId" is not provided or not found`,
    );
  }
  return {
    id: entry.id,
    slug: entry.slug,
    name,
    cardName: entry.cardName ?? base?.cardName,
    firstName: base?.firstName,
    lastName: base?.lastName,
    commonName: base?.commonName,
    rating: entry.rating,
    position: entry.position ?? base?.position,
    altPositions: entry.altPositions ?? base?.altPositions ?? [],
    programId: entry.programId ?? base?.programId,
    programName: entry.programName ?? base?.programName,
    clubName: entry.clubName ?? base?.clubName,
    nationName: entry.nationName ?? base?.nationName,
    leagueName: entry.leagueName ?? base?.leagueName,
    auctionable: entry.auctionable ?? base?.auctionable,
    foot: entry.foot ?? base?.foot,
    weakFoot: entry.weakFoot ?? base?.weakFoot,
    skillMovesLevel: entry.skillMovesLevel ?? base?.skillMovesLevel,
    heightCm: entry.heightCm ?? base?.heightCm,
    weightKg: entry.weightKg ?? base?.weightKg,
    workRateAtt: entry.workRateAtt ?? base?.workRateAtt,
    workRateDef: entry.workRateDef ?? base?.workRateDef,
    birthday: entry.birthday ?? base?.birthday,
    stats,
    totalStats: computeTotalStats(stats) ?? base?.totalStats,
    metaRating: base?.metaRating,
    traits:
      entry.traits !== undefined
        ? normalizeTraits(entry.traits)
        : (base?.traits ?? []),
    playStyles:
      entry.playStyles !== undefined
        ? normalizePlayStyles(entry.playStyles)
        : (base?.playStyles ?? []),
    skills: base?.skills ?? [],
    relatedCardIds: base?.relatedCardIds ?? [],
    starSigningsBuy: undefined,
    starSigningsSell: undefined,
    availableImageKinds,
    nameColor: entry.nameColor ?? base?.nameColor,
    ratingColor: entry.ratingColor ?? base?.ratingColor,
    positionColor: entry.positionColor ?? base?.positionColor,
    addedAt: now,
    fetchedAt: now,
    parseVersion: base?.parseVersion ?? 2,
  };
}
