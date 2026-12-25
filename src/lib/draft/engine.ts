export type DraftPoolId = "A" | "B" | "C";

export const POOL_A_PITY_CAP = 70;
export const POOL_B_PITY_CAP = 10;
export const POOL_A_HEADLINE_PCT = 1.5;
export const POOL_B_BASE_PCT = 18;
export const POOL_C_HEADLINE_PCT = 80.5;
export const POOL_B_BASE_RATE = 0.18;

export type DraftPoolAEntry = {
  playerId: string;
  /** Displayed headline drop rate in percent (sum across Pool A = 1.5%). */
  displayOddsPct: number;
  /** Upstream OVR fallback when the player row has not been hydrated yet. */
  ovr?: number;
};

export type DraftPoolBTier = {
  ovr: number;
  /** Displayed tier drop rate in percent (sum across Pool B tiers = 18%). */
  tierOddsPct: number;
  playerIds: readonly string[];
};

export type DraftPoolCBucket = {
  ovr: number;
  /** Displayed tier drop rate in percent (sum across Pool C buckets = 80.5%). */
  displayOddsPct: number;
};

export type DraftStatus = "active" | "upcoming" | "ended";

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
  isNew?: boolean;
  tradeablePct: number;
  poolA: readonly DraftPoolAEntry[];
  poolB: readonly DraftPoolBTier[];
  poolC: readonly DraftPoolCBucket[];
};

export type DraftPull = {
  drawNumber: number;
  pool: DraftPoolId;
  /** Real catalog player id for Pool A/B, undefined for generic Pool C buckets. */
  playerId?: string;
  ovr: number;
  /** True when this pull was triggered by hard pity (draw 70 for A, draw 10 for B+). */
  guaranteed: boolean;
};

export type DraftSimulationState = {
  totalDraws: number;
  /** Consecutive draws since the last Pool A pull (0..69). */
  pityACount: number;
  /** Consecutive draws since the last Pool A or Pool B pull (0..9). */
  pityBCount: number;
  poolCounts: Record<DraftPoolId, number>;
  /** Full chronological history (oldest -> newest). */
  history: DraftPull[];
};

export type DrawsToHitPoint = {
  draw: number;
  /** Cumulative probability in [0, 1] of hitting this pool on or before `draw`. */
  cdf: number;
};

export type DrawsToHitAnalytics = {
  pool: DraftPoolId;
  mean: number;
  median: number;
  p90: number;
  maxDraw: number;
  guaranteedAt?: number;
  points: DrawsToHitPoint[];
};

export function createInitialDraftState(): DraftSimulationState {
  return {
    totalDraws: 0,
    pityACount: 0,
    pityBCount: 0,
    poolCounts: { A: 0, B: 0, C: 0 },
    history: [],
  };
}

/**
 * Exact piecewise Pool A conditional hazard h_A(n) matching FC Mobile / FCMHub's
 * 70-draw pity schedule (Mean 42.6, Median 42, 90% 70, hard pity at draw 70).
 */
export function poolAHazardRate(drawInCycle: number): number {
  const n = Math.max(1, Math.trunc(drawInCycle));
  if (n >= POOL_A_PITY_CAP) return 1;
  if (n <= 5) return 0.005;
  if (n <= 10) return 0.0075;
  if (n <= 15) return 0.01;
  if (n <= 20) return 0.015;
  if (n <= 30) return 0.02;
  if (n <= 40) return 0.025;
  if (n <= 50) return 0.03;
  return 0.035;
}

/**
 * Resolve exact pool probabilities for the next draw given current pity counters.
 * - Draw 70 since last Pool A: guaranteed Pool A (100%).
 * - Draw 10 since last Pool B+: guaranteed Pool B or higher without boosting Pool A.
 * - Normal draw: Pool A = h_A(n), Pool B = 18%, Pool C = remainder.
 */
export function resolvePoolProbabilities(
  pityACount: number,
  pityBCount: number,
): { A: number; B: number; C: number; guaranteedPool?: "A" | "B" } {
  const nextDrawA = pityACount + 1;
  const nextDrawB = pityBCount + 1;

  if (nextDrawA >= POOL_A_PITY_CAP) {
    return { A: 1, B: 0, C: 0, guaranteedPool: "A" };
  }

  const pA = poolAHazardRate(nextDrawA);
  if (nextDrawB >= POOL_B_PITY_CAP) {
    return { A: pA, B: 1 - pA, C: 0, guaranteedPool: "B" };
  }

  const pB = POOL_B_BASE_RATE;
  const pC = Math.max(0, 1 - pA - pB);
  return { A: pA, B: pB, C: pC };
}

function pickWeighted<T>(
  items: readonly T[],
  getWeight: (item: T) => number,
  u: number,
): T {
  const total = items.reduce((sum, item) => sum + Math.max(0, getWeight(item)), 0);
  if (total <= 0 || items.length === 0) {
    throw new Error("Weighted selection requires at least one positive weight");
  }
  const target = Math.min(Math.max(u, 0), 0.999999999999) * total;
  let acc = 0;
  for (const item of items) {
    acc += Math.max(0, getWeight(item));
    if (target < acc) {
      return item;
    }
  }
  return items[items.length - 1]!;
}

/** Perform one draw and return the pull plus updated immutable state. */
export function simulateSingleDraw(
  config: DraftConfig,
  state: DraftSimulationState,
  ovrByPlayerId: ReadonlyMap<string, number>,
  rng: () => number = Math.random,
): { pull: DraftPull; nextState: DraftSimulationState } {
  const probs = resolvePoolProbabilities(state.pityACount, state.pityBCount);
  const rPool = rng();
  let pool: DraftPoolId;
  if (rPool < probs.A) {
    pool = "A";
  } else if (rPool < probs.A + probs.B) {
    pool = "B";
  } else {
    pool = "C";
  }

  const drawNumber = state.totalDraws + 1;
  let playerId: string | undefined;
  let ovr: number;

  if (pool === "A") {
    const picked = pickWeighted(config.poolA, (entry) => entry.displayOddsPct, rng());
    playerId = picked.playerId;
    ovr = ovrByPlayerId.get(picked.playerId) ?? picked.ovr ?? 0;
  } else if (pool === "B") {
    const tier = pickWeighted(config.poolB, (entry) => entry.tierOddsPct, rng());
    const idx = Math.min(
      tier.playerIds.length - 1,
      Math.floor(Math.max(0, rng()) * tier.playerIds.length),
    );
    playerId = tier.playerIds[idx]!;
    ovr = ovrByPlayerId.get(playerId) ?? tier.ovr;
  } else {
    const bucket = pickWeighted(config.poolC, (entry) => entry.displayOddsPct, rng());
    ovr = bucket.ovr;
  }

  const guaranteed =
    (probs.guaranteedPool === "A" && pool === "A") ||
    (probs.guaranteedPool === "B" && (pool === "B" || pool === "A"));

  const pull: DraftPull = {
    drawNumber,
    pool,
    playerId,
    ovr,
    guaranteed,
  };

  // Immediate reset: Pool A resets both A and B+ counters; Pool B resets B+ counter.
  const nextPityA = pool === "A" ? 0 : state.pityACount + 1;
  const nextPityB = pool === "A" || pool === "B" ? 0 : state.pityBCount + 1;

  const nextState: DraftSimulationState = {
    totalDraws: drawNumber,
    pityACount: nextPityA,
    pityBCount: nextPityB,
    poolCounts: {
      A: state.poolCounts.A + (pool === "A" ? 1 : 0),
      B: state.poolCounts.B + (pool === "B" ? 1 : 0),
      C: state.poolCounts.C + (pool === "C" ? 1 : 0),
    },
    history: [...state.history, pull],
  };

  return { pull, nextState };
}

/** Perform `count` sequential draws (e.g. 1 or 10), resetting pity immediately mid-batch. */
export function simulateBatch(
  config: DraftConfig,
  state: DraftSimulationState,
  count: number,
  ovrByPlayerId: ReadonlyMap<string, number>,
  rng: () => number = Math.random,
): { pulls: DraftPull[]; nextState: DraftSimulationState } {
  const pulls: DraftPull[] = [];
  let totalDraws = state.totalDraws;
  let pityACount = state.pityACount;
  let pityBCount = state.pityBCount;
  const poolCounts = { ...state.poolCounts };

  for (let i = 0; i < count; i += 1) {
    const step = simulateSingleDraw(
      config,
      { totalDraws, pityACount, pityBCount, poolCounts, history: [] },
      ovrByPlayerId,
      rng,
    );
    pulls.push(step.pull);
    totalDraws = step.nextState.totalDraws;
    pityACount = step.nextState.pityACount;
    pityBCount = step.nextState.pityBCount;
    poolCounts.A = step.nextState.poolCounts.A;
    poolCounts.B = step.nextState.poolCounts.B;
    poolCounts.C = step.nextState.poolCounts.C;
  }

  return {
    pulls,
    nextState: {
      totalDraws,
      pityACount,
      pityBCount,
      poolCounts,
      history: [...state.history, ...pulls],
    },
  };
}

const POOL_RANK: Record<DraftPoolId, number> = { A: 3, B: 2, C: 1 };

export function comparePullImportance(a: DraftPull, b: DraftPull): number {
  const rankDiff = POOL_RANK[b.pool] - POOL_RANK[a.pool];
  if (rankDiff !== 0) return rankDiff;
  if (b.ovr !== a.ovr) return b.ovr - a.ovr;
  return b.drawNumber - a.drawNumber;
}

export function sortKeptPulls(history: readonly DraftPull[]): DraftPull[] {
  return [...history].sort(comparePullImportance);
}

export function bestPullInBatch(pulls: readonly DraftPull[]): DraftPull | undefined {
  if (pulls.length === 0) return undefined;
  return [...pulls].sort(comparePullImportance)[0];
}

export function poolARemaining(state: DraftSimulationState): number {
  return Math.max(1, POOL_A_PITY_CAP - state.pityACount);
}

export function poolBRemaining(state: DraftSimulationState): number {
  return Math.max(1, POOL_B_PITY_CAP - state.pityBCount);
}

/**
 * Exact theoretical draws-to-first-hit distribution & summary stats (mean, median, 90th pct)
 * matching FCMHub's "Số lượt đến Nhóm A / B / C" chart.
 */
export function computeDrawsToHitAnalytics(pool: DraftPoolId): DrawsToHitAnalytics {
  if (pool === "A") {
    const points: DrawsToHitPoint[] = [];
    let survival = 1;
    let mean = 0;
    let median = POOL_A_PITY_CAP;
    let medianFound = false;
    let p90 = POOL_A_PITY_CAP;
    let p90Found = false;

    for (let d = 1; d <= POOL_A_PITY_CAP; d += 1) {
      const h = poolAHazardRate(d);
      const pmf = d === POOL_A_PITY_CAP ? survival : survival * h;
      survival = Math.max(0, survival - pmf);
      const cdf = d === POOL_A_PITY_CAP ? 1 : 1 - survival;
      mean += d * pmf;
      if (!medianFound && cdf >= 0.5) {
        median = d;
        medianFound = true;
      }
      if (!p90Found && cdf >= 0.9) {
        p90 = d;
        p90Found = true;
      }
      points.push({ draw: d, cdf });
    }

    return {
      pool: "A",
      mean: Math.round(mean * 10) / 10,
      median,
      p90,
      maxDraw: POOL_A_PITY_CAP,
      guaranteedAt: POOL_A_PITY_CAP,
      points,
    };
  }

  if (pool === "B") {
    const points: DrawsToHitPoint[] = [];
    let survival = 1;
    let mean = 0;
    let median = POOL_B_PITY_CAP;
    let medianFound = false;
    let p90 = POOL_B_PITY_CAP;
    let p90Found = false;

    for (let d = 1; d <= POOL_B_PITY_CAP; d += 1) {
      const pmf = d === POOL_B_PITY_CAP ? survival : survival * POOL_B_BASE_RATE;
      survival = Math.max(0, survival - pmf);
      const cdf = d === POOL_B_PITY_CAP ? 1 : 1 - survival;
      mean += d * pmf;
      if (!medianFound && cdf >= 0.5) {
        median = d;
        medianFound = true;
      }
      if (!p90Found && cdf >= 0.9) {
        p90 = d;
        p90Found = true;
      }
      points.push({ draw: d, cdf });
    }

    return {
      pool: "B",
      mean: Math.round(mean * 10) / 10,
      median,
      p90,
      maxDraw: POOL_B_PITY_CAP,
      guaranteedAt: POOL_B_PITY_CAP,
      points,
    };
  }

  // Pool C: geometric first-hit using draw-1 base C rate (1 - 0.18 - h_A(1) = 0.815)
  const pC = 1 - POOL_B_BASE_RATE - poolAHazardRate(1);
  const maxDraw = 10;
  const points: DrawsToHitPoint[] = [];
  let survival = 1;
  let median = 1;
  let medianFound = false;
  let p90 = 2;
  let p90Found = false;

  for (let d = 1; d <= maxDraw; d += 1) {
    const pmf = survival * pC;
    survival = Math.max(0, survival - pmf);
    const cdf = 1 - survival;
    if (!medianFound && cdf >= 0.5) {
      median = d;
      medianFound = true;
    }
    if (!p90Found && cdf >= 0.9) {
      p90 = d;
      p90Found = true;
    }
    points.push({ draw: d, cdf });
  }

  return {
    pool: "C",
    mean: Math.round((1 / pC) * 10) / 10,
    median,
    p90,
    maxDraw,
    points,
  };
}
