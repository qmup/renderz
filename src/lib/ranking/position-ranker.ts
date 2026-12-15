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

/**
 * Per-position base-attribute weights (sum = 1.00), calibrated against
 * FCMHub's 12-position Hub Rating rankings (base stats before rank/training).
 */
const POSITION_STAT_WEIGHTS: Record<RankedPosition, StatWeights> = {
  ST: {
    spd: 0.17,
    acc: 0.15,
    fin: 0.17,
    pos: 0.08,
    sho: 0.06,
    vol: 0.03,
    rea: 0.1,
    bac: 0.06,
    dri: 0.05,
    agi: 0.03,
    spa: 0.05,
    cur: 0.03,
    str: 0.01,
    hea: 0.01,
  },
  LW: {
    acc: 0.16,
    spd: 0.13,
    fin: 0.16,
    lsa: 0.08,
    sho: 0.06,
    vol: 0.03,
    pos: 0.03,
    dri: 0.09,
    agi: 0.07,
    bal: 0.06,
    rea: 0.05,
    bac: 0.04,
    cur: 0.02,
    cro: 0.01,
    str: 0.01,
  },
  RW: {
    acc: 0.16,
    spd: 0.13,
    fin: 0.16,
    lsa: 0.08,
    sho: 0.06,
    vol: 0.03,
    pos: 0.03,
    dri: 0.09,
    agi: 0.07,
    bal: 0.06,
    rea: 0.05,
    bac: 0.04,
    cur: 0.02,
    cro: 0.01,
    str: 0.01,
  },
  CAM: {
    acc: 0.14,
    spd: 0.1,
    agi: 0.1,
    dri: 0.07,
    bac: 0.06,
    rea: 0.05,
    spa: 0.1,
    vis: 0.07,
    cur: 0.05,
    lpa: 0.02,
    fin: 0.09,
    lsa: 0.07,
    vol: 0.05,
    sho: 0.03,
  },
  LM: {
    acc: 0.16,
    spd: 0.14,
    bac: 0.09,
    agi: 0.08,
    rea: 0.07,
    bal: 0.04,
    dri: 0.06,
    fin: 0.07,
    lsa: 0.05,
    sho: 0.04,
    vol: 0.02,
    spa: 0.06,
    cur: 0.03,
    cro: 0.03,
    sta: 0.06,
  },
  RM: {
    acc: 0.16,
    spd: 0.14,
    bac: 0.09,
    agi: 0.08,
    rea: 0.07,
    bal: 0.04,
    dri: 0.06,
    fin: 0.07,
    lsa: 0.05,
    sho: 0.04,
    vol: 0.02,
    spa: 0.06,
    cur: 0.03,
    cro: 0.03,
    sta: 0.06,
  },
  // Box-to-box profile: all 6 stat categories contribute meaningfully
  CM: {
    spa: 0.11,
    lpa: 0.09,
    vis: 0.06,
    acc: 0.08,
    spd: 0.07,
    bac: 0.07,
    agi: 0.05,
    bal: 0.05,
    rea: 0.04,
    dri: 0.03,
    str: 0.07,
    agg: 0.06,
    sta: 0.02,
    awr: 0.05,
    mrk: 0.04,
    stt: 0.04,
    sho: 0.04,
    lsa: 0.02,
    fin: 0.01,
  },
  CDM: {
    awr: 0.16,
    mrk: 0.13,
    stt: 0.11,
    slt: 0.07,
    str: 0.08,
    agg: 0.07,
    hea: 0.04,
    jmp: 0.02,
    spa: 0.11,
    lpa: 0.05,
    vis: 0.02,
    spd: 0.04,
    acc: 0.03,
    rea: 0.04,
    bac: 0.03,
  },
  // Defense-first + pace fullbacks (matching FCMHub LB/RB rankings)
  LB: {
    slt: 0.15,
    stt: 0.13,
    awr: 0.12,
    mrk: 0.1,
    acc: 0.14,
    spd: 0.12,
    spa: 0.07,
    cro: 0.04,
    agg: 0.05,
    str: 0.04,
    agi: 0.02,
    rea: 0.02,
  },
  RB: {
    slt: 0.15,
    stt: 0.13,
    awr: 0.12,
    mrk: 0.1,
    acc: 0.14,
    spd: 0.12,
    spa: 0.07,
    cro: 0.04,
    agg: 0.05,
    str: 0.04,
    agi: 0.02,
    rea: 0.02,
  },
  CB: {
    awr: 0.14,
    slt: 0.13,
    mrk: 0.12,
    stt: 0.11,
    spd: 0.1,
    acc: 0.1,
    str: 0.08,
    jmp: 0.07,
    hea: 0.04,
    agg: 0.03,
    rea: 0.05,
    agi: 0.03,
  },
  GK: {
    rea: 0.25,
    han: 0.23,
    gkp: 0.2,
    gkd: 0.17,
    ref: 0.12,
    gkk: 0.03,
  },
};

const AVG_FALLBACK_WEIGHTS: Record<RankedPosition, StatWeights> = {
  ST: { avg1: 0.32, avg2: 0.34, avg3: 0.08, avg4: 0.24, avg6: 0.02 },
  LW: { avg1: 0.29, avg2: 0.36, avg3: 0.03, avg4: 0.31, avg6: 0.01 },
  RW: { avg1: 0.29, avg2: 0.36, avg3: 0.03, avg4: 0.31, avg6: 0.01 },
  CAM: { avg1: 0.24, avg2: 0.24, avg3: 0.24, avg4: 0.28 },
  LM: { avg1: 0.3, avg2: 0.18, avg3: 0.12, avg4: 0.34, avg6: 0.06 },
  RM: { avg1: 0.3, avg2: 0.18, avg3: 0.12, avg4: 0.34, avg6: 0.06 },
  CM: { avg1: 0.15, avg2: 0.07, avg3: 0.26, avg4: 0.24, avg5: 0.13, avg6: 0.15 },
  CDM: { avg1: 0.07, avg3: 0.18, avg4: 0.07, avg5: 0.47, avg6: 0.21 },
  LB: { avg1: 0.26, avg3: 0.11, avg4: 0.04, avg5: 0.5, avg6: 0.09 },
  RB: { avg1: 0.26, avg3: 0.11, avg4: 0.04, avg5: 0.5, avg6: 0.09 },
  CB: { avg1: 0.2, avg4: 0.08, avg5: 0.5, avg6: 0.22 },
  GK: { avg1: 0.17, avg2: 0.2, avg3: 0.23, avg4: 0.12, avg5: 0.03, avg6: 0.25 },
};

/**
 * Per-PlayStyle relevance weights (points per Level 1 Silver unit) by position.
 * Scaled by level multiplier (L1 = 1.0x, L2 Gold = 2.15x, L3 Purple = 3.0x).
 */
const PLAYSTYLE_WEIGHTS_BY_POSITION: Record<RankedPosition, StatWeights> = {
  ST: {
    PLAYSTYLE_FINESSE_SHOT: 5.0,
    PLAYSTYLE_TRICKSTER: 4.6,
    PLAYSTYLE_CLINICAL_FINISHER: 3.1,
    PLAYSTYLE_SPEED_DRIBBLER: 2.3,
    PLAYSTYLE_INCISIVE_THROUGH: 1.5,
    PLAYSTYLE_ACCELERATOR: 1.3,
    PLAYSTYLE_POWER_SHOT: 1.2,
    PLAYSTYLE_TIKI_TAKA: 0.8,
    PLAYSTYLE_INTIMIDATOR: 0.7,
    PLAYSTYLE_AERIAL_DEFENSE: 0.4,
  },
  LW: {
    PLAYSTYLE_FINESSE_SHOT: 5.8,
    PLAYSTYLE_TRICKSTER: 5.4,
    PLAYSTYLE_SPEED_DRIBBLER: 4.3,
    PLAYSTYLE_CLINICAL_FINISHER: 3.4,
    PLAYSTYLE_ACCELERATOR: 2.6,
    PLAYSTYLE_INCISIVE_THROUGH: 1.5,
    PLAYSTYLE_WHIPPED_CROSSER: 1.3,
    PLAYSTYLE_TIKI_TAKA: 1.0,
    PLAYSTYLE_POWER_SHOT: 1.0,
    PLAYSTYLE_INTIMIDATOR: 0.6,
    PLAYSTYLE_RELENTLESS_STAMINA: 0.4,
  },
  RW: {
    PLAYSTYLE_FINESSE_SHOT: 5.8,
    PLAYSTYLE_TRICKSTER: 5.4,
    PLAYSTYLE_SPEED_DRIBBLER: 4.3,
    PLAYSTYLE_CLINICAL_FINISHER: 3.4,
    PLAYSTYLE_ACCELERATOR: 2.6,
    PLAYSTYLE_INCISIVE_THROUGH: 1.5,
    PLAYSTYLE_WHIPPED_CROSSER: 1.3,
    PLAYSTYLE_TIKI_TAKA: 1.0,
    PLAYSTYLE_POWER_SHOT: 1.0,
    PLAYSTYLE_INTIMIDATOR: 0.6,
    PLAYSTYLE_RELENTLESS_STAMINA: 0.4,
  },
  CAM: {
    PLAYSTYLE_FINESSE_SHOT: 5.0,
    PLAYSTYLE_TRICKSTER: 4.5,
    PLAYSTYLE_CLINICAL_FINISHER: 3.5,
    PLAYSTYLE_BULLET_PASS: 2.6,
    PLAYSTYLE_TIKI_TAKA: 2.4,
    PLAYSTYLE_SPEED_DRIBBLER: 2.1,
    PLAYSTYLE_INCISIVE_THROUGH: 2.1,
    PLAYSTYLE_ACCELERATOR: 1.8,
    PLAYSTYLE_DEAD_BALL: 1.4,
    PLAYSTYLE_DRIVEN_LOB_THROUGH: 1.4,
    PLAYSTYLE_POWER_SHOT: 1.0,
  },
  LM: {
    PLAYSTYLE_FINESSE_SHOT: 5.2,
    PLAYSTYLE_TRICKSTER: 4.6,
    PLAYSTYLE_SPEED_DRIBBLER: 4.0,
    PLAYSTYLE_CLINICAL_FINISHER: 3.0,
    PLAYSTYLE_ACCELERATOR: 3.0,
    PLAYSTYLE_WHIPPED_CROSSER: 2.4,
    PLAYSTYLE_DEAD_BALL: 1.8,
    PLAYSTYLE_TIKI_TAKA: 1.6,
    PLAYSTYLE_RELENTLESS_STAMINA: 1.2,
    PLAYSTYLE_INCISIVE_THROUGH: 1.0,
  },
  RM: {
    PLAYSTYLE_FINESSE_SHOT: 5.2,
    PLAYSTYLE_TRICKSTER: 4.6,
    PLAYSTYLE_SPEED_DRIBBLER: 4.0,
    PLAYSTYLE_CLINICAL_FINISHER: 3.0,
    PLAYSTYLE_ACCELERATOR: 3.0,
    PLAYSTYLE_WHIPPED_CROSSER: 2.4,
    PLAYSTYLE_DEAD_BALL: 1.8,
    PLAYSTYLE_TIKI_TAKA: 1.6,
    PLAYSTYLE_RELENTLESS_STAMINA: 1.2,
    PLAYSTYLE_INCISIVE_THROUGH: 1.0,
  },
  CM: {
    PLAYSTYLE_BULLET_PASS: 4.8,
    PLAYSTYLE_TIKI_TAKA: 4.0,
    PLAYSTYLE_RELENTLESS_STAMINA: 3.6,
    PLAYSTYLE_FINESSE_SHOT: 3.6,
    PLAYSTYLE_STAND_TACKLE_MASTER: 3.6,
    PLAYSTYLE_INTIMIDATOR: 3.3,
    PLAYSTYLE_POWER_SHOT: 3.2,
    PLAYSTYLE_DRIVEN_LOB_THROUGH: 2.9,
    PLAYSTYLE_HARD_TACKLE_MASTER: 2.2,
    PLAYSTYLE_TRICKSTER: 1.8,
    PLAYSTYLE_INCISIVE_THROUGH: 1.6,
    PLAYSTYLE_SPEED_DRIBBLER: 1.3,
    PLAYSTYLE_ACCELERATOR: 1.1,
    PLAYSTYLE_WHIPPED_CROSSER: 0.4,
  },
  CDM: {
    PLAYSTYLE_STAND_TACKLE_MASTER: 5.4,
    PLAYSTYLE_BULLET_PASS: 4.1,
    PLAYSTYLE_INTIMIDATOR: 3.5,
    PLAYSTYLE_DRIVEN_LOB_THROUGH: 3.0,
    PLAYSTYLE_HARD_TACKLE_MASTER: 2.2,
    PLAYSTYLE_RELENTLESS_STAMINA: 1.8,
    PLAYSTYLE_POWER_SHOT: 1.6,
    PLAYSTYLE_TIKI_TAKA: 1.6,
    PLAYSTYLE_ACCELERATOR: 1.0,
  },
  LB: {
    PLAYSTYLE_ACCELERATOR: 4.6,
    PLAYSTYLE_STAND_TACKLE_MASTER: 4.4,
    PLAYSTYLE_INTIMIDATOR: 4.0,
    PLAYSTYLE_HARD_TACKLE_MASTER: 3.3,
    PLAYSTYLE_SPEED_DRIBBLER: 2.5,
    PLAYSTYLE_WHIPPED_CROSSER: 2.1,
    PLAYSTYLE_RELENTLESS_STAMINA: 2.0,
    PLAYSTYLE_BULLET_PASS: 2.0,
    PLAYSTYLE_FINESSE_SHOT: 1.6,
  },
  RB: {
    PLAYSTYLE_ACCELERATOR: 4.6,
    PLAYSTYLE_STAND_TACKLE_MASTER: 4.4,
    PLAYSTYLE_INTIMIDATOR: 4.0,
    PLAYSTYLE_HARD_TACKLE_MASTER: 3.3,
    PLAYSTYLE_SPEED_DRIBBLER: 2.5,
    PLAYSTYLE_WHIPPED_CROSSER: 2.1,
    PLAYSTYLE_RELENTLESS_STAMINA: 2.0,
    PLAYSTYLE_BULLET_PASS: 2.0,
    PLAYSTYLE_FINESSE_SHOT: 1.6,
  },
  CB: {
    PLAYSTYLE_STAND_TACKLE_MASTER: 6.4,
    PLAYSTYLE_ACCELERATOR: 5.6,
    PLAYSTYLE_INTIMIDATOR: 3.0,
    PLAYSTYLE_HARD_TACKLE_MASTER: 3.0,
    PLAYSTYLE_AERIAL_DEFENSE: 0.9,
    PLAYSTYLE_BULLET_PASS: 0.7,
    PLAYSTYLE_RELENTLESS_STAMINA: 0.7,
  },
  GK: {
    PLAYSTYLE_DEFLECTOR: 4.4,
    PLAYSTYLE_SUPER_RUSH: 0.6,
  },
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
  const table = PLAYSTYLE_WEIGHTS_BY_POSITION[position];
  const fallbackWeight = position === "GK" ? 0.2 : 0.5;
  const scored = playStyles
    .map((ps) => {
      const key = (ps.key ?? "").toUpperCase();
      const base = table[key] ?? fallbackWeight;
      const lvl = ps.level ?? 1;
      const mult = lvl >= 3 ? 3.0 : lvl === 2 ? 2.15 : 1.0;
      return base * mult;
    })
    .sort((a, b) => b - a);

  let total = 0;
  for (let i = 0; i < scored.length; i += 1) {
    const decay = i === 0 ? 1.0 : i === 1 ? 0.9 : 0.5;
    total += scored[i]! * decay;
  }
  return Math.min(26, total);
}

function computeWeakFootAndSkillMovesBonus(
  weakFootRaw: string | undefined,
  skillMovesRaw: string | undefined,
  position: RankedPosition,
): number {
  if (position === "GK") {
    return 0;
  }
  const wf = parseStarCount(weakFootRaw);
  const sm = parseStarCount(skillMovesRaw);

  let wfPts = 0;
  let smPts = 0;

  if (position === "ST") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 3.5 : wf === 4 ? 1.2 : wf === 3 ? -2.0 : -5.5;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 4.8 : sm === 4 ? 0.8 : sm === 3 ? -1.8 : -4.5;
    }
  } else if (position === "LW" || position === "RW") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 6.4 : wf === 4 ? 3.4 : wf === 3 ? -2.0 : -5.8;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 6.0 : sm === 4 ? 1.6 : sm === 3 ? -1.8 : -4.5;
    }
  } else if (position === "CAM") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 5.2 : wf === 4 ? 2.8 : wf === 3 ? -1.4 : -5.0;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 5.4 : sm === 4 ? 1.6 : sm === 3 ? -1.4 : -4.0;
    }
  } else if (position === "LM" || position === "RM") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 5.6 : wf === 4 ? 3.2 : wf === 3 ? -2.8 : -6.0;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 5.6 : sm === 4 ? 2.4 : sm === 3 ? -1.5 : -4.2;
    }
  } else if (position === "CM") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 4.2 : wf === 4 ? 1.3 : wf === 3 ? -0.7 : -2.5;
    }
    if (sm !== undefined) {
      smPts = sm >= 5 ? 2.2 : sm === 4 ? 0.7 : sm === 3 ? 0 : -1.5;
    }
  } else if (position === "CDM") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 1.0 : wf === 4 ? 0.3 : 0;
    }
  } else if (position === "LB" || position === "RB") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 1.2 : wf === 4 ? 0.3 : 0;
    }
    if (sm !== undefined) {
      smPts = sm >= 4 ? 1.0 : sm === 3 ? 0 : -0.8;
    }
  } else if (position === "CB") {
    if (wf !== undefined) {
      wfPts = wf >= 5 ? 1.2 : wf === 4 ? 0.4 : 0;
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
    // Height is decisive for FC Mobile GKs, plateauing at 200cm (matches FCMHub)
    const clamped = Math.max(176, Math.min(200, heightCm));
    return (clamped - 190) * 2.05;
  }
  if (position === "CB") {
    const clamped = Math.max(175, Math.min(196, heightCm));
    return (clamped - 184) * 0.14;
  }
  if (position === "LB" || position === "RB") {
    const clamped = Math.max(168, Math.min(193, heightCm));
    return (clamped - 178) * 0.16;
  }
  if (position === "ST") {
    const clamped = Math.max(170, Math.min(195, heightCm));
    return (clamped - 180) * 0.08;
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

  if (position === "ST" || position === "LW" || position === "RW") {
    return att === "high" ? 2.0 : att === "low" ? -2.0 : 0;
  }
  if (position === "CAM") {
    return att === "low" ? -1.5 : 0;
  }
  if (position === "LM" || position === "RM") {
    return (
      (def === "high" ? 1.6 : def === "low" ? -0.8 : 0) +
      (att === "high" ? 0.4 : 0)
    );
  }
  if (position === "CM") {
    return (
      (def === "high" ? 1.8 : def === "low" ? -1.8 : 0) +
      (att === "high" ? 0.3 : att === "low" ? -0.6 : 0)
    );
  }
  if (position === "CDM") {
    return (
      (def === "high" ? 2.4 : def === "low" ? -2.4 : 0) +
      (att === "high" ? -2.0 : att === "low" ? 0.8 : 0)
    );
  }
  if (position === "LB" || position === "RB") {
    return (
      (def === "high" ? 1.5 : def === "low" ? -2.0 : 0) +
      (att === "high" ? -0.7 : 0)
    );
  }
  if (position === "CB") {
    return (
      (def === "high" ? 4.0 : def === "low" ? -4.0 : 0) +
      (att === "high" ? -2.2 : att === "low" ? 0.8 : 0)
    );
  }
  return 0;
}

/**
 * Compute internal FC Mobile meta score for a player at a specific position.
 * Derived purely from base card stats, PlayStyles, weak foot, skill moves,
 * work rates, and physical profile (mirroring FCMHub Hub Rating).
 * Higher score = higher rank (#1, #2, #3...).
 */
export function computePositionMetaScore(
  player: RankablePlayerRow,
  position: RankedPosition,
): number {
  const baseStats = computeWeightedStats(player.stats, position, player.rating);
  const psBonus = computePlayStyleBonus(player.playStyles, position);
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
  return baseStats + psBonus + wfSmBonus + heightBonus + workRateBonus;
}

/**
 * Dedup key for identical tradeable/untradeable twin cards of the same release.
 * Includes programName, PlayStyle signature, and summary stat signature so
 * distinct releases sharing the same programId (e.g. TOTS Ultimate vs TOTS
 * Premium Nominee) are never collapsed into each other.
 */
function twinGroupKey(player: RankablePlayerRow, slot: RankedPosition): string {
  const prog = player.eventProgramId ?? player.programId ?? "";
  const progName = (player.programName ?? "").trim().toLowerCase();
  const psSig = [...player.playStyles]
    .map((ps) => `${(ps.key ?? ps.name ?? ps.id).toUpperCase()}:${ps.level ?? 1}`)
    .sort()
    .join(",");
  const byKey = new Map<string, number>();
  for (const s of player.stats) {
    byKey.set(s.key.toLowerCase(), s.value);
  }
  const avgSig = ["avg1", "avg2", "avg3", "avg4", "avg5", "avg6"]
    .map((k) => byKey.get(k) ?? "")
    .join(",");
  return `${slot}|${player.name.toLowerCase()}|${player.rating}|${prog}|${progName}|${psSig}|${avgSig}`;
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
