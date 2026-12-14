import { describe, expect, it } from "vitest";
import { DRAFT_CATALOG, listVisibleDrafts } from "@/lib/draft/catalog";
import {
  POOL_A_PITY_CAP,
  POOL_B_PITY_CAP,
  computeDrawsToHitAnalytics,
  createInitialDraftState,
  poolAHazardRate,
  poolARemaining,
  poolBRemaining,
  resolvePoolProbabilities,
  simulateBatch,
  type DraftConfig,
} from "@/lib/draft/engine";

const TEST_DRAFT: DraftConfig = {
  slug: "rivals-e",
  programId: "PROGRAM_RV27",
  titleEn: "Rivals Draft E",
  titleVi: "Chiêu Mộ Rivals E",
  startsAt: "2026-12-10T01:00:00Z",
  endsAt: "2026-12-17T01:00:00Z",
  tradeablePct: 1,
  poolA: [
    { playerId: "30924071", displayOddsPct: 0.15 },
    { playerId: "30924067", displayOddsPct: 0.6 },
    { playerId: "30924061", displayOddsPct: 0.75 },
  ],
  poolB: [
    { ovr: 121, tierOddsPct: 4, playerIds: ["24055295", "30924041"] },
    { ovr: 120, tierOddsPct: 6, playerIds: ["24055327", "24055313"] },
    { ovr: 119, tierOddsPct: 8, playerIds: ["30924033", "30924051"] },
  ],
  poolC: [
    { ovr: 118, displayOddsPct: 16.1 },
    { ovr: 117, displayOddsPct: 16.1 },
    { ovr: 116, displayOddsPct: 16.1 },
    { ovr: 115, displayOddsPct: 16.1 },
    { ovr: 114, displayOddsPct: 16.1 },
  ],
};

const OVR_MAP = new Map<string, number>([
  ["30924071", 124],
  ["30924067", 123],
  ["30924061", 122],
  ["24055295", 121],
  ["30924041", 121],
  ["24055327", 120],
  ["24055313", 120],
  ["30924033", 119],
  ["30924051", 119],
]);

/** Deterministic Mulberry32 PRNG for reproducible statistical assertions. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("draft probability engine", () => {
  it("matches exact FCMHub draws-to-hit analytics for Pool A, B, and C", () => {
    const a = computeDrawsToHitAnalytics("A");
    expect(a.mean).toBe(42.6);
    expect(a.median).toBe(42);
    expect(a.p90).toBe(70);
    expect(a.guaranteedAt).toBe(70);
    expect(a.points).toHaveLength(70);
    expect(a.points[0]!.cdf).toBeCloseTo(0.005, 4);
    expect(a.points[41]!.cdf).toBeCloseTo(0.5057, 3);
    expect(a.points[68]!.cdf).toBeCloseTo(0.8029, 3);
    expect(a.points[69]!.cdf).toBe(1);

    const b = computeDrawsToHitAnalytics("B");
    expect(b.mean).toBe(4.8);
    expect(b.median).toBe(4);
    expect(b.p90).toBe(10);
    expect(b.guaranteedAt).toBe(10);
    expect(b.points[9]!.cdf).toBe(1);

    const c = computeDrawsToHitAnalytics("C");
    expect(c.mean).toBe(1.2);
    expect(c.median).toBe(1);
    expect(c.p90).toBe(2);
    expect(c.points[0]!.cdf).toBeCloseTo(0.815, 3);
  });

  it("does not boost Pool A rate on the 10th Pool B+ pity draw", () => {
    const tenth = resolvePoolProbabilities(9, 9);
    expect(tenth.A).toBe(poolAHazardRate(10));
    expect(tenth.A).toBe(0.0075);
    expect(tenth.B).toBeCloseTo(1 - 0.0075, 6);
    expect(tenth.C).toBe(0);
    expect(tenth.guaranteedPool).toBe("B");
  });

  it("enforces hard pity at draw 70 for Pool A and draw 10 for Pool B+", () => {
    // Always return 0.999 so random draws never hit A or B early.
    const worstRng = () => 0.999;
    const { pulls, nextState } = simulateBatch(
      TEST_DRAFT,
      createInitialDraftState(),
      140,
      OVR_MAP,
      worstRng,
    );

    const aDraws = pulls.filter((p) => p.pool === "A").map((p) => p.drawNumber);
    expect(aDraws).toEqual([70, 140]);
    expect(pulls[69]!.guaranteed).toBe(true);
    expect(pulls[139]!.guaranteed).toBe(true);

    // Every 10th draw must be Pool B or higher (never > 9 consecutive Pool C draws).
    let consecutiveC = 0;
    for (const pull of pulls) {
      if (pull.pool === "C") {
        consecutiveC += 1;
        expect(consecutiveC).toBeLessThan(POOL_B_PITY_CAP);
      } else {
        consecutiveC = 0;
      }
    }
    expect(nextState.pityACount).toBe(0);
    expect(nextState.pityBCount).toBe(0);
  });

  it("resets Pool A pity immediately mid-batch during a x10 draw", () => {
    // Draw #5 hits Pool A (rPool = 0.001 < 0.005); all other draws return 0.99 (Pool C).
    let call = 0;
    const scriptedRng = () => {
      call += 1;
      // Each draw calls rng() twice: first for pool, second for card/bucket.
      const drawIndex = Math.ceil(call / 2);
      const isPoolRoll = call % 2 === 1;
      if (drawIndex === 5 && isPoolRoll) {
        return 0.001;
      }
      return 0.99;
    };

    const { pulls, nextState } = simulateBatch(
      TEST_DRAFT,
      createInitialDraftState(),
      10,
      OVR_MAP,
      scriptedRng,
    );

    expect(pulls[4]!.pool).toBe("A");
    expect(nextState.totalDraws).toBe(10);
    // 5 draws happened AFTER draw #5 -> 65 remaining until next guaranteed Pool A
    expect(poolARemaining(nextState)).toBe(POOL_A_PITY_CAP - 5);
    expect(poolBRemaining(nextState)).toBe(POOL_B_PITY_CAP - 5);
  });

  it("converges to exact empirical hit rates and Pool A/B weights over 100k draws", () => {
    const rng = mulberry32(20261215);
    const { pulls } = simulateBatch(
      TEST_DRAFT,
      createInitialDraftState(),
      100_000,
      OVR_MAP,
      rng,
    );

    // Pool A mean draws-to-hit = 42.6 -> empirical Pool A rate ≈ 1 / 42.57 ≈ 2.349%
    const aPulls = pulls.filter((p) => p.pool === "A");
    const empiricalARate = aPulls.length / pulls.length;
    expect(empiricalARate).toBeGreaterThan(0.022);
    expect(empiricalARate).toBeLessThan(0.025);

    // Within Pool A: Thuram 10% (0.15/1.5), Ribery 40% (0.6/1.5), Matuidi 50% (0.75/1.5)
    const thuramShare =
      aPulls.filter((p) => p.playerId === "30924071").length / aPulls.length;
    const riberyShare =
      aPulls.filter((p) => p.playerId === "30924067").length / aPulls.length;
    const matuidiShare =
      aPulls.filter((p) => p.playerId === "30924061").length / aPulls.length;

    expect(thuramShare).toBeGreaterThan(0.08);
    expect(thuramShare).toBeLessThan(0.12);
    expect(riberyShare).toBeGreaterThan(0.37);
    expect(riberyShare).toBeLessThan(0.43);
    expect(matuidiShare).toBeGreaterThan(0.47);
    expect(matuidiShare).toBeLessThan(0.53);

    // Within Pool B: 4/18 (22.2%), 6/18 (33.3%), 8/18 (44.4%)
    const bPulls = pulls.filter((p) => p.pool === "B");
    const b121Share = bPulls.filter((p) => p.ovr === 121).length / bPulls.length;
    const b120Share = bPulls.filter((p) => p.ovr === 120).length / bPulls.length;
    const b119Share = bPulls.filter((p) => p.ovr === 119).length / bPulls.length;

    expect(b121Share).toBeGreaterThan(0.205);
    expect(b121Share).toBeLessThan(0.24);
    expect(b120Share).toBeGreaterThan(0.315);
    expect(b120Share).toBeLessThan(0.35);
    expect(b119Share).toBeGreaterThan(0.425);
    expect(b119Share).toBeLessThan(0.465);
  });

  it("merges active + upcoming drafts sorted furthest-future-first and excludes ended ones", () => {
    const dec15 = Date.parse("2026-12-15T00:00:00Z");
    const visible = listVisibleDrafts(DRAFT_CATALOG, dec15);
    expect(visible.map((d) => d.slug)).toEqual([
      "rivals-h",
      "shapeshifters-b",
      "rivals-g",
      "shapeshifters-a",
      "stellar-sagittarius",
      "rivals-f",
      "rivals-e",
    ]);

    // After Dec 18, Rivals E (ended Dec 17) is automatically excluded.
    const dec18 = Date.parse("2026-12-18T00:00:00Z");
    const afterDec18 = listVisibleDrafts(DRAFT_CATALOG, dec18);
    expect(afterDec18.some((d) => d.slug === "rivals-e")).toBe(false);
    expect(afterDec18).toHaveLength(6);
  });
});
