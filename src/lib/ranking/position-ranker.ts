import type {
  AvailableImageKind,
  PlayerStat,
  PlayerTrait,
  PlayStyle,
} from "@/lib/domain/player";

export const RANKED_POSITIONS = [
  "ST",
  "LW",
  "RW",
  "CAM",
  "LM",
  "CM",
  "RM",
  "CDM",
  "LB",
  "CB",
  "RB",
  "GK",
] as const;

export type RankedPosition = (typeof RANKED_POSITIONS)[number];

export function isRankedPosition(value: string): value is RankedPosition {
  return (RANKED_POSITIONS as readonly string[]).includes(value);
}

export function normalizeRankedPosition(
  raw: string | null | undefined,
): RankedPosition {
  const upper = (raw ?? "").trim().toUpperCase();
  if (isRankedPosition(upper)) {
    return upper;
  }
  if (upper === "CF") return "ST";
  if (upper === "LWB") return "LB";
  if (upper === "RWB") return "RB";
  return "ST";
}

/** Map rare secondary codes (CF/LWB/RWB) into the 12 ranked slots. */
function mapPositionToRankedSlot(pos: string | null | undefined): RankedPosition | null {
  const upper = (pos ?? "").trim().toUpperCase();
  if (isRankedPosition(upper)) return upper;
  if (upper === "CF") return "ST";
  if (upper === "LWB") return "LB";
  if (upper === "RWB") return "RB";
  return null;
}

export type RankablePlayerRow = {
  id: string;
  slug: string;
  name: string;
  cardName?: string;
  rating: number;
  position?: string;
  altPositions: string[];
  programId?: string;
  eventProgramId?: string;
  programName?: string;
  auctionable?: boolean;
  heightCm?: number;
  weakFoot?: string;
  skillMovesLevel?: string;
  workRateAtt?: string;
  workRateDef?: string;
  stats: PlayerStat[];
  playStyles: PlayStyle[];
  traits: PlayerTrait[];
  availableImageKinds: AvailableImageKind[];
  nameColor?: string;
  ratingColor?: string;
  positionColor?: string;
  starSigningsBuy?: number;
  addedAt?: number;
};

export type RankedPlayerEntry = {
  rank: number;
  position: RankedPosition;
  isAlt: boolean;
  /** Internal meta score used strictly for ordering (not shown in UI). */
  internalScore: number;
  player: RankablePlayerRow;
  /** Twin IDs (e.g. untradeable copy of same card) sharing this rank. */
  twinIds: string[];
};

export type PlayerPositionBadge = {
  position: RankedPosition;
  rank: number;
  isAlt: boolean;
  totalInPosition: number;
};

type StatWeights = Readonly<Record<string, number>>;

const POSITION_STAT_WEIGHTS: Record<RankedPosition, StatWeights> = {
  ST: {
    fin: 0.18,
    spd: 0.14,
    acc: 0.14,
    sho: 0.11,
    pos: 0.10,
    dri: 0.10,
    bac: 0.08,
    agi: 0.07,
    rea: 0.05,
    hea: 0.03,
  },
  LW: {
    acc: 0.17,
    spd: 0.17,
    dri: 0.15,
    agi: 0.12,
    fin: 0.11,
    bac: 0.09,
    cro: 0.07,
    sho: 0.06,
    bal: 0.04,
    spa: 0.02,
  },
  RW: {
    acc: 0.17,
    spd: 0.17,
    dri: 0.15,
    agi: 0.12,
    fin: 0.11,
    bac: 0.09,
    cro: 0.07,
    sho: 0.06,
    bal: 0.04,
    spa: 0.02,
  },
  CAM: {
    dri: 0.15,
    vis: 0.14,
    spa: 0.13,
    fin: 0.12,
    agi: 0.11,
    bac: 0.11,
    acc: 0.09,
    spd: 0.07,
    sho: 0.05,
    lsa: 0.03,
  },
  LM: {
    acc: 0.16,
    spd: 0.16,
    dri: 0.14,
    cro: 0.12,
    agi: 0.10,
    spa: 0.10,
    bac: 0.09,
    fin: 0.07,
    sta: 0.06,
  },
  RM: {
    acc: 0.16,
    spd: 0.16,
    dri: 0.14,
    cro: 0.12,
    agi: 0.10,
    spa: 0.10,
    bac: 0.09,
    fin: 0.07,
    sta: 0.06,
  },
  CM: {
    spa: 0.15,
    lpa: 0.12,
    vis: 0.12,
    dri: 0.11,
    bac: 0.10,
    acc: 0.08,
    spd: 0.08,
    awr: 0.08,
    stt: 0.08,
    str: 0.04,
    rea: 0.04,
  },
  CDM: {
    awr: 0.17,
    stt: 0.16,
    mrk: 0.13,
    slt: 0.10,
    str: 0.10,
    spa: 0.10,
    lpa: 0.08,
    spd: 0.06,
    acc: 0.05,
    agg: 0.05,
  },
  LB: {
    spd: 0.17,
    acc: 0.16,
    stt: 0.14,
    slt: 0.12,
    awr: 0.11,
    mrk: 0.10,
    cro: 0.07,
    agi: 0.07,
    str: 0.06,
  },
  RB: {
    spd: 0.17,
    acc: 0.16,
    stt: 0.14,
    slt: 0.12,
    awr: 0.11,
    mrk: 0.10,
    cro: 0.07,
    agi: 0.07,
    str: 0.06,
  },
  CB: {
    awr: 0.17,
    mrk: 0.16,
    stt: 0.16,
    slt: 0.12,
    str: 0.11,
    hea: 0.08,
    spd: 0.08,
    acc: 0.06,
    jmp: 0.03,
    agg: 0.03,
  },
  GK: {
    ref: 0.25,
    gkd: 0.24,
    gkp: 0.22,
    han: 0.16,
    gkk: 0.07,
    rea: 0.06,
  },
};

const AVG_FALLBACK_WEIGHTS: Record<RankedPosition, StatWeights> = {
  ST: { avg1: 0.28, avg2: 0.38, avg3: 0.07, avg4: 0.22, avg6: 0.05 },
  LW: { avg1: 0.34, avg2: 0.20, avg3: 0.12, avg4: 0.31, avg6: 0.03 },
  RW: { avg1: 0.34, avg2: 0.20, avg3: 0.12, avg4: 0.31, avg6: 0.03 },
  CAM: { avg1: 0.18, avg2: 0.22, avg3: 0.28, avg4: 0.30, avg6: 0.02 },
  LM: { avg1: 0.32, avg2: 0.14, avg3: 0.22, avg4: 0.28, avg6: 0.04 },
  RM: { avg1: 0.32, avg2: 0.14, avg3: 0.22, avg4: 0.28, avg6: 0.04 },
  CM: { avg1: 0.16, avg2: 0.10, avg3: 0.30, avg4: 0.22, avg5: 0.14, avg6: 0.08 },
  CDM: { avg1: 0.12, avg3: 0.18, avg4: 0.08, avg5: 0.44, avg6: 0.18 },
  LB: { avg1: 0.33, avg3: 0.12, avg4: 0.10, avg5: 0.35, avg6: 0.10 },
  RB: { avg1: 0.33, avg3: 0.12, avg4: 0.10, avg5: 0.35, avg6: 0.10 },
  CB: { avg1: 0.14, avg5: 0.62, avg6: 0.24 },
  GK: { avg1: 0.24, avg2: 0.22, avg3: 0.16, avg4: 0.25, avg5: 0.07, avg6: 0.06 },
};

const TOP_PLAYSTYLES_BY_POSITION: Record<RankedPosition, ReadonlySet<string>> = {
  ST: new Set([
    "PLAYSTYLE_CLINICAL_FINISHER",
    "PLAYSTYLE_FINESSE_SHOT",
    "PLAYSTYLE_POWER_SHOT",
    "PLAYSTYLE_AERIAL_DEFENSE",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_TRICKSTER",
  ]),
  LW: new Set([
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_TRICKSTER",
    "PLAYSTYLE_FINESSE_SHOT",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_CLINICAL_FINISHER",
  ]),
  RW: new Set([
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_TRICKSTER",
    "PLAYSTYLE_FINESSE_SHOT",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_CLINICAL_FINISHER",
  ]),
  CAM: new Set([
    "PLAYSTYLE_INCISIVE_THROUGH",
    "PLAYSTYLE_TIKI_TAKA",
    "PLAYSTYLE_FINESSE_SHOT",
    "PLAYSTYLE_TRICKSTER",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_BULLET_PASS",
    "PLAYSTYLE_DEAD_BALL",
  ]),
  LM: new Set([
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_TRICKSTER",
    "PLAYSTYLE_FINESSE_SHOT",
  ]),
  RM: new Set([
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_TRICKSTER",
    "PLAYSTYLE_FINESSE_SHOT",
  ]),
  CM: new Set([
    "PLAYSTYLE_TIKI_TAKA",
    "PLAYSTYLE_INCISIVE_THROUGH",
    "PLAYSTYLE_DRIVEN_LOB_THROUGH",
    "PLAYSTYLE_BULLET_PASS",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_STAND_TACKLE_MASTER",
    "PLAYSTYLE_INTIMIDATOR",
    "PLAYSTYLE_FINESSE_SHOT",
  ]),
  CDM: new Set([
    "PLAYSTYLE_STAND_TACKLE_MASTER",
    "PLAYSTYLE_HARD_TACKLE_MASTER",
    "PLAYSTYLE_INTIMIDATOR",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_AERIAL_DEFENSE",
    "PLAYSTYLE_DRIVEN_LOB_THROUGH",
    "PLAYSTYLE_TIKI_TAKA",
  ]),
  LB: new Set([
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_STAND_TACKLE_MASTER",
    "PLAYSTYLE_HARD_TACKLE_MASTER",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_SLIDE_TACKLE",
  ]),
  RB: new Set([
    "PLAYSTYLE_ACCELERATOR",
    "PLAYSTYLE_SPEED_DRIBBLER",
    "PLAYSTYLE_STAND_TACKLE_MASTER",
    "PLAYSTYLE_HARD_TACKLE_MASTER",
    "PLAYSTYLE_WHIPPED_CROSSER",
    "PLAYSTYLE_RELENTLESS_STAMINA",
    "PLAYSTYLE_SLIDE_TACKLE",
  ]),
  CB: new Set([
    "PLAYSTYLE_STAND_TACKLE_MASTER",
    "PLAYSTYLE_HARD_TACKLE_MASTER",
    "PLAYSTYLE_INTIMIDATOR",
    "PLAYSTYLE_AERIAL_DEFENSE",
    "PLAYSTYLE_SLIDE_TACKLE",
    "PLAYSTYLE_RELENTLESS_STAMINA",
  ]),
  GK: new Set(["PLAYSTYLE_DEFLECTOR", "PLAYSTYLE_SUPER_RUSH"]),
};

const TOP_TRAITS_BY_POSITION: Record<RankedPosition, ReadonlySet<string>> = {
  ST: new Set(["13", "25", "22", "17", "16", "8", "14"]),
  LW: new Set(["13", "25", "17", "14", "12", "16"]),
  RW: new Set(["13", "25", "17", "14", "12", "16"]),
  CAM: new Set(["13", "18", "16", "15", "14", "25", "17"]),
  LM: new Set(["17", "12", "13", "14", "15", "28"]),
  RM: new Set(["17", "12", "13", "14", "15", "28"]),
  CM: new Set(["18", "15", "16", "13", "5", "28", "7"]),
  CDM: new Set(["7", "15", "5", "22", "28", "10", "29"]),
  LB: new Set(["7", "12", "17", "5", "28", "29"]),
  RB: new Set(["7", "12", "17", "5", "28", "29"]),
  CB: new Set(["7", "22", "29", "5", "10", "15"]),
  GK: new Set(["23", "21", "20", "10"]),
};

export function parseStarCount(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const paren = raw.match(/\((\d)\)/);
  if (paren?.[1]) return Number(paren[1]);
  const digit = raw.match(/(\d)/);
  if (digit?.[1]) return Number(digit[1]);
  const stars = raw.match(/★/g);
  if (stars && stars.length > 0) return stars.length;
  return undefined;
}

function parseWorkRateLevel(raw: string | undefined): "high" | "med" | "low" | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes("high")) return "high";
  if (lower.includes("low")) return "low";
  if (lower.includes("med")) return "med";
  return undefined;
}

function computeWeightedStats(
  stats: readonly PlayerStat[],
  position: RankedPosition,
  fallbackRating: number,
): number {
  const byKey = new Map<string, number>();
  for (const s of stats) {
    byKey.set(s.key.toLowerCase(), s.value);
  }

  const weights = POSITION_STAT_WEIGHTS[position];
  let sum = 0;
  let weightTotal = 0;
  for (const [key, w] of Object.entries(weights)) {
    const v = byKey.get(key);
    if (v !== undefined) {
      sum += v * w;
      weightTotal += w;
    }
  }
  if (weightTotal >= 0.5) {
    return sum / weightTotal;
  }

  const avgWeights = AVG_FALLBACK_WEIGHTS[position];
  let avgSum = 0;
  let avgWeightTotal = 0;
  for (const [key, w] of Object.entries(avgWeights)) {
    const v = byKey.get(key);
    if (v !== undefined) {
      avgSum += v * w;
      avgWeightTotal += w;
    }
  }
  if (avgWeightTotal > 0) {
    return avgSum / avgWeightTotal;
  }
  return fallbackRating;
}

function computePlayStyleBonus(
  playStyles: readonly PlayStyle[],
  position: RankedPosition,
): number {
  if (playStyles.length === 0) return 0;
  const preferred = TOP_PLAYSTYLES_BY_POSITION[position];
  const scored = playStyles
    .map((ps) => {
      const key = (ps.key ?? "").toUpperCase();
      const affinity = preferred.has(key) ? 1.0 : 0.45;
      const lvl = ps.level ?? 1;
      const tierPoints = lvl >= 3 ? 11 : lvl === 2 ? 8 : 4;
      return tierPoints * affinity;
    })
    .sort((a, b) => b - a);

  // Diminishing returns beyond the 2nd PlayStyle
  let total = 0;
  for (let i = 0; i < scored.length; i += 1) {
    const decay = i === 0 ? 1 : i === 1 ? 0.85 : 0.5;
    total += scored[i]! * decay;
  }
  return Math.min(20, total);
}

function computeTraitBonus(
  traits: readonly PlayerTrait[],
  position: RankedPosition,
): number {
  if (traits.length === 0) return 0;
  const preferred = TOP_TRAITS_BY_POSITION[position];
  let bonus = 0;
  for (const t of traits) {
    if (preferred.has(t.id)) {
      bonus += 1.4;
    } else if (t.id !== "4" && t.id !== "9") {
      // Avoid rewarding Injury Prone (4) / Selfish (9)
      bonus += 0.3;
    }
  }
  return Math.min(5, bonus);
}

function computeWeakFootAndSkillMovesBonus(
  weakFootRaw: string | undefined,
  skillMovesRaw: string | undefined,
  position: RankedPosition,
): number {
  if (position === "GK" || position === "CB") {
    return 0;
  }
  const wf = parseStarCount(weakFootRaw);
  const sm = parseStarCount(skillMovesRaw);

  let wfPts = 0;
  let smPts = 0;

  if (
    position === "ST" ||
    position === "LW" ||
    position === "RW" ||
    position === "CAM"
  ) {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 9 : wf === 4 ? 4.5 : wf === 3 ? -3.5 : -10;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 4.5 : sm === 4 ? 2.5 : sm === 3 ? -2.5 : -7;
    }
  } else if (position === "LM" || position === "RM" || position === "CM") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 6 : wf === 4 ? 3 : wf === 3 ? -1.5 : -5;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 3 : sm === 4 ? 1.5 : sm === 3 ? -1 : -4;
    }
  } else {
    // CDM, LB, RB
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 2.5 : wf === 4 ? 1 : 0;
    }
    if (sm !== undefined) {
      smPts = sm >= 4 ? 1 : 0;
    }
  }
  return wfPts + smPts;
}

function computeHeightBonus(
  heightCm: number | undefined,
  position: RankedPosition,
): number {
  if (!heightCm || !Number.isFinite(heightCm)) return 0;
  if (position === "GK") {
    // Height is huge for FC Mobile goalkeepers (195-200cm meta sweet spot)
    const clamped = Math.max(175, Math.min(202, heightCm));
    return (clamped - 189) * 1.45;
  }
  if (position === "CB") {
    const clamped = Math.max(174, Math.min(198, heightCm));
    return (clamped - 185) * 0.75;
  }
  if (position === "CDM") {
    const clamped = Math.max(170, Math.min(195, heightCm));
    return (clamped - 180) * 0.3;
  }
  if (position === "ST") {
    // Balanced meta ST height sweet spot 178-192cm
    if (heightCm >= 180 && heightCm <= 192) return 2;
    if (heightCm >= 175 && heightCm <= 195) return 0.5;
    return -1;
  }
  return 0;
}

function computeWorkRateBonus(
  attRaw: string | undefined,
  defRaw: string | undefined,
  position: RankedPosition,
): number {
  const att = parseWorkRateLevel(attRaw);
  const def = parseWorkRateLevel(defRaw);
  if (!att && !def) return 0;

  if (
    position === "ST" ||
    position === "LW" ||
    position === "RW" ||
    position === "CAM"
  ) {
    return att === "high" ? 2 : att === "low" ? -2.5 : 0.5;
  }
  if (position === "CB") {
    let pts = def === "high" ? 2.2 : def === "low" ? -3 : 0.5;
    if (att === "high" && def !== "high") pts -= 1.5;
    return pts;
  }
  if (position === "CDM") {
    return (def === "high" ? 2.2 : def === "low" ? -2.5 : 0.5) + (att === "med" ? 0.5 : 0);
  }
  // CM, LM, RM, LB, RB
  if (att === "high" && def === "high") return 2.5;
  if (att === "high" || def === "high") return 1.2;
  if (att === "low" && def === "low") return -2.5;
  return 0;
}

/**
 * Compute internal FC Mobile meta score for a player at a specific position.
 * Higher score = higher rank (#1, #2, #3...).
 */
export function computePositionMetaScore(
  player: RankablePlayerRow,
  position: RankedPosition,
): number {
  const baseStats = computeWeightedStats(player.stats, position, player.rating);
  const ovrAnchor = player.rating * 0.22;
  const psBonus = computePlayStyleBonus(player.playStyles, position);
  const traitBonus = computeTraitBonus(player.traits, position);
  const wfSmBonus = computeWeakFootAndSkillMovesBonus(
    player.weakFoot,
    player.skillMovesLevel,
    position,
  );
  const heightBonus = computeHeightBonus(player.heightCm, position);
  const workRateBonus = computeWorkRateBonus(
    player.workRateAtt,
    player.workRateDef,
    position,
  );
  return (
    baseStats * 0.78 +
    ovrAnchor +
    psBonus +
    traitBonus +
    wfSmBonus +
    heightBonus +
    workRateBonus
  );
}

/** Dedup key for identical tradeable/untradeable twin cards of the same release. */
function twinGroupKey(player: RankablePlayerRow, slot: RankedPosition): string {
  const prog = player.eventProgramId ?? player.programId ?? "";
  return `${slot}|${player.name.toLowerCase()}|${player.rating}|${prog}`;
}

export type PositionRankingsSnapshot = {
  generatedAt: number;
  /** Ranked list per position including primary-only cards (canonical twins deduped). */
  primaryByPosition: Record<RankedPosition, RankedPlayerEntry[]>;
  /** Ranked list per position including both primary + alternate-position cards. */
  withAltByPosition: Record<RankedPosition, RankedPlayerEntry[]>;
  /** Quick lookup for `/players/[id]` badges (works for both canonical and untradeable twin IDs). */
  badgesByPlayerId: Map<string, PlayerPositionBadge[]>;
};

function buildOnePositionList(
  rows: readonly RankablePlayerRow[],
  position: RankedPosition,
  includeAlt: boolean,
): RankedPlayerEntry[] {
  const grouped = new Map<
    string,
    {
      canonical: RankablePlayerRow;
      isAlt: boolean;
      internalScore: number;
      twinIds: string[];
    }
  >();

  for (const player of rows) {
    const primarySlot = mapPositionToRankedSlot(player.position);
    const isPrimary = primarySlot === position;
    const isAltMatch =
      !isPrimary &&
      includeAlt &&
      player.altPositions.some((alt) => mapPositionToRankedSlot(alt) === position);

    if (!isPrimary && !isAltMatch) {
      continue;
    }

    const score = computePositionMetaScore(player, position);
    const key = twinGroupKey(player, position);
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        canonical: player,
        isAlt: !isPrimary,
        internalScore: score,
        twinIds: [player.id],
      });
      continue;
    }

    existing.twinIds.push(player.id);
    // Prefer primary over alt, tradeable over untradeable, higher score, newer card
    const preferNew =
      (existing.isAlt && isPrimary) ||
      (existing.isAlt === !isPrimary &&
        existing.canonical.auctionable !== true &&
        player.auctionable === true) ||
      (existing.isAlt === !isPrimary &&
        existing.canonical.auctionable === player.auctionable &&
        score > existing.internalScore);

    if (preferNew) {
      existing.canonical = player;
      existing.isAlt = !isPrimary;
      existing.internalScore = score;
    }
  }

  const sorted = [...grouped.values()].sort((a, b) => {
    const scoreDiff = b.internalScore - a.internalScore;
    if (Math.abs(scoreDiff) > 1e-6) {
      return scoreDiff;
    }
    return (
      b.canonical.rating - a.canonical.rating ||
      (b.canonical.addedAt ?? 0) - (a.canonical.addedAt ?? 0) ||
      a.canonical.id.localeCompare(b.canonical.id)
    );
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    position,
    isAlt: entry.isAlt,
    internalScore: entry.internalScore,
    player: entry.canonical,
    twinIds: entry.twinIds,
  }));
}

export function buildPositionRankingsSnapshot(
  rows: readonly RankablePlayerRow[],
  now = Date.now(),
): PositionRankingsSnapshot {
  const primaryByPosition = {} as Record<RankedPosition, RankedPlayerEntry[]>;
  const withAltByPosition = {} as Record<RankedPosition, RankedPlayerEntry[]>;
  const badgesByPlayerId = new Map<string, PlayerPositionBadge[]>();

  for (const pos of RANKED_POSITIONS) {
    primaryByPosition[pos] = buildOnePositionList(rows, pos, false);
    withAltByPosition[pos] = buildOnePositionList(rows, pos, true);
  }

  // Build O(1) lookup for player detail badges:
  // - Primary position uses rank in `primaryByPosition` (matches default `/best?position=POS`)
  // - Alternate positions use rank in `withAltByPosition` (matches `/best?position=POS&alt=1`)
  for (const pos of RANKED_POSITIONS) {
    const primaryList = primaryByPosition[pos];
    for (const entry of primaryList) {
      const badge: PlayerPositionBadge = {
        position: pos,
        rank: entry.rank,
        isAlt: false,
        totalInPosition: primaryList.length,
      };
      for (const id of entry.twinIds) {
        const list = badgesByPlayerId.get(id) ?? [];
        list.push(badge);
        badgesByPlayerId.set(id, list);
      }
    }

    const withAltList = withAltByPosition[pos];
    for (const entry of withAltList) {
      if (!entry.isAlt) continue;
      const badge: PlayerPositionBadge = {
        position: pos,
        rank: entry.rank,
        isAlt: true,
        totalInPosition: withAltList.length,
      };
      for (const id of entry.twinIds) {
        const list = badgesByPlayerId.get(id) ?? [];
        list.push(badge);
        badgesByPlayerId.set(id, list);
      }
    }
  }

  for (const [id, badges] of badgesByPlayerId.entries()) {
    badges.sort((a, b) => {
      if (a.isAlt !== b.isAlt) return a.isAlt ? 1 : -1;
      return a.rank - b.rank;
    });
    badgesByPlayerId.set(id, badges);
  }

  return {
    generatedAt: now,
    primaryByPosition,
    withAltByPosition,
    badgesByPlayerId,
  };
}
