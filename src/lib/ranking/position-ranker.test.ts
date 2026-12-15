import { describe, expect, it } from "vitest";
import {
  buildPositionRankingsSnapshot,
  computePositionMetaScore,
  type RankablePlayerRow,
} from "@/lib/ranking/position-ranker";

function makePlayer(overrides: Partial<RankablePlayerRow> & { id: string; name: string }): RankablePlayerRow {
  return {
    slug: overrides.name.toLowerCase().replace(/\s+/g, "-"),
    rating: 120,
    position: "ST",
    altPositions: [],
    stats: [],
    playStyles: [],
    traits: [],
    availableImageKinds: [],
    ...overrides,
  };
}

describe("position-ranker", () => {
  it("ranks tall meta GK ahead of shorter higher-OVR GK and rewards PlayStyles", () => {
    const vds = makePlayer({
      id: "1",
      name: "van der Sar",
      rating: 120,
      position: "GK",
      heightCm: 197,
      stats: [
        { key: "ref", value: 152 },
        { key: "gkd", value: 151 },
        { key: "gkp", value: 150 },
        { key: "han", value: 148 },
        { key: "gkk", value: 138 },
        { key: "rea", value: 142 },
      ],
      playStyles: [{ id: "569209936", key: "PLAYSTYLE_DEFLECTOR", level: 2 }],
    });
    const shortGk = makePlayer({
      id: "2",
      name: "Short GK",
      rating: 122,
      position: "GK",
      heightCm: 185,
      stats: [
        { key: "ref", value: 153 },
        { key: "gkd", value: 152 },
        { key: "gkp", value: 150 },
        { key: "han", value: 148 },
        { key: "gkk", value: 138 },
        { key: "rea", value: 142 },
      ],
    });
    expect(computePositionMetaScore(vds, "GK")).toBeGreaterThan(
      computePositionMetaScore(shortGk, "GK"),
    );
  });

  it("deduplicates tradeable/untradeable twins and shares #rank badges across both IDs + alt positions", () => {
    const mbappeTradeable = makePlayer({
      id: "100",
      name: "Kylian Mbappé",
      rating: 124,
      position: "ST",
      altPositions: ["LW"],
      programId: "PROGRAM_TOTY26",
      auctionable: true,
      weakFoot: "5★",
      skillMovesLevel: "5★",
      heightCm: 182,
      workRateAtt: "PlayerInfo_WorkRate_High",
      stats: [
        { key: "fin", value: 162 },
        { key: "spd", value: 165 },
        { key: "acc", value: 166 },
        { key: "dri", value: 160 },
      ],
      playStyles: [{ id: "1181482826", key: "PLAYSTYLE_CLINICAL_FINISHER", level: 2 }],
    });
    const mbappeUntradeable = {
      ...mbappeTradeable,
      id: "101",
      auctionable: false,
    };
    const otherSt = makePlayer({
      id: "102",
      name: "Second Striker",
      rating: 121,
      position: "ST",
      programId: "PROGRAM_TOTY26",
      weakFoot: "4★",
      skillMovesLevel: "4★",
      stats: [
        { key: "fin", value: 150 },
        { key: "spd", value: 150 },
        { key: "acc", value: 150 },
        { key: "dri", value: 148 },
      ],
    });

    const snap = buildPositionRankingsSnapshot([
      mbappeUntradeable,
      otherSt,
      mbappeTradeable,
    ]);

    // Twins deduped on ST: #1 is canonical tradeable Mbappé (#100), #2 is Second Striker (#102)
    expect(snap.primaryByPosition.ST.map((e) => [e.rank, e.player.id])).toEqual([
      [1, "100"],
      [2, "102"],
    ]);

    // Both #100 and untradeable twin #101 receive #1 ST (primary) and #1 LW (alt)
    expect(snap.badgesByPlayerId.get("100")).toEqual([
      { position: "ST", rank: 1, isAlt: false, totalInPosition: 2 },
      { position: "LW", rank: 1, isAlt: true, totalInPosition: 1 },
    ]);
    expect(snap.badgesByPlayerId.get("101")).toEqual([
      { position: "ST", rank: 1, isAlt: false, totalInPosition: 2 },
      { position: "LW", rank: 1, isAlt: true, totalInPosition: 1 },
    ]);
  });
});
