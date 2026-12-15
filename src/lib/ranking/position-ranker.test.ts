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

  it("keeps distinct variants in the same program separate (e.g. TOTS Ultimate vs TOTS Nominee)", () => {
    const oliseUltimate = makePlayer({
      id: "24044704",
      name: "Michael Olise",
      rating: 120,
      position: "RW",
      programId: "PROGRAM_TOTS26",
      programName: "TOTS 26 Ultimate Player",
      auctionable: false,
      weakFoot: "5★",
      skillMovesLevel: "5★",
      stats: [
        { key: "avg1", value: 156 },
        { key: "avg2", value: 147 },
        { key: "avg3", value: 149 },
        { key: "avg4", value: 155 },
      ],
      playStyles: [
        { id: "187923184", key: "PLAYSTYLE_FINESSE_SHOT", level: 2 },
        { id: "1012306335", key: "PLAYSTYLE_TRICKSTER", level: 1 },
      ],
    });
    const oliseNomineeTradeable = makePlayer({
      id: "24035919",
      name: "Michael Olise",
      rating: 120,
      position: "RW",
      programId: "PROGRAM_TOTS26",
      programName: "TOTS 26 Premium Nominee Player",
      auctionable: true,
      weakFoot: "4★",
      skillMovesLevel: "4★",
      stats: [
        { key: "avg1", value: 149 },
        { key: "avg2", value: 140 },
        { key: "avg3", value: 144 },
        { key: "avg4", value: 148 },
      ],
      playStyles: [],
    });

    const snap = buildPositionRankingsSnapshot([
      oliseNomineeTradeable,
      oliseUltimate,
    ]);
    expect(snap.primaryByPosition.RW.map((e) => e.player.id)).toEqual([
      "24044704",
      "24035919",
    ]);
  });

  it("weights Deflector strongly above Rush Out on GK and caps height at 200cm", () => {
    const vds = makePlayer({
      id: "30917314",
      name: "Edwin van der Sar",
      rating: 120,
      position: "GK",
      heightCm: 197,
      stats: [
        { key: "gkd", value: 156 },
        { key: "gkp", value: 157 },
        { key: "han", value: 158 },
        { key: "ref", value: 157 },
        { key: "gkk", value: 153 },
        { key: "rea", value: 156 },
      ],
      playStyles: [
        { id: "1", key: "PLAYSTYLE_DEFLECTOR", level: 2 },
        { id: "2", key: "PLAYSTYLE_SUPER_RUSH", level: 1 },
      ],
    });
    const koller = makePlayer({
      id: "30924706",
      name: "Jan Koller",
      rating: 122,
      position: "GK",
      heightCm: 202,
      stats: [
        { key: "gkd", value: 155 },
        { key: "gkp", value: 153 },
        { key: "han", value: 156 },
        { key: "ref", value: 154 },
        { key: "gkk", value: 146 },
        { key: "rea", value: 152 },
      ],
      playStyles: [{ id: "2", key: "PLAYSTYLE_SUPER_RUSH", level: 2 }],
    });
    expect(computePositionMetaScore(vds, "GK")).toBeGreaterThan(
      computePositionMetaScore(koller, "GK"),
    );
  });

  it("rewards Anticipate and Accelerator on CB without over-penalizing agile CB height", () => {
    const cannavaro = makePlayer({
      id: "30922828",
      name: "Fabio Cannavaro",
      rating: 123,
      position: "CB",
      heightCm: 176,
      workRateAtt: "PlayerInfo_WorkRate_Low",
      workRateDef: "PlayerInfo_WorkRate_High",
      stats: [
        { key: "awr", value: 163 },
        { key: "mrk", value: 162 },
        { key: "stt", value: 162 },
        { key: "slt", value: 164 },
        { key: "spd", value: 147 },
        { key: "acc", value: 150 },
        { key: "str", value: 155 },
        { key: "jmp", value: 153 },
        { key: "hea", value: 154 },
        { key: "agg", value: 148 },
        { key: "rea", value: 155 },
        { key: "agi", value: 149 },
      ],
      playStyles: [
        { id: "1", key: "PLAYSTYLE_STAND_TACKLE_MASTER", level: 2 },
        { id: "2", key: "PLAYSTYLE_ACCELERATOR", level: 1 },
      ],
    });
    const stam = makePlayer({
      id: "30918604",
      name: "Jaap Stam",
      rating: 120,
      position: "CB",
      heightCm: 191,
      workRateAtt: "PlayerInfo_WorkRate_Med",
      workRateDef: "PlayerInfo_WorkRate_High",
      stats: [
        { key: "awr", value: 156 },
        { key: "mrk", value: 157 },
        { key: "stt", value: 158 },
        { key: "slt", value: 158 },
        { key: "spd", value: 145 },
        { key: "acc", value: 146 },
        { key: "str", value: 157 },
        { key: "jmp", value: 150 },
        { key: "hea", value: 157 },
        { key: "agg", value: 155 },
        { key: "rea", value: 140 },
        { key: "agi", value: 130 },
      ],
      playStyles: [
        { id: "3", key: "PLAYSTYLE_INTIMIDATOR", level: 2 },
        { id: "4", key: "PLAYSTYLE_AERIAL_DEFENSE", level: 1 },
      ],
    });
    expect(computePositionMetaScore(cannavaro, "CB")).toBeGreaterThan(
      computePositionMetaScore(stam, "CB"),
    );
  });
});
