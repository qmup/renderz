import { describe, expect, it } from "vitest";
import {
  buildCustomVnPlayer,
  expandPlayerOverrides,
  mergeStatOverrides,
  normalizePlayStyles,
  normalizeTraits,
  parseVnOverridesConfig,
  resolveTargetVnRating,
} from "@/lib/catalog/vn-overrides";
import { parsePlayerId, type Player } from "@/lib/domain/player";

const SAMPLE_GERRARD: Player = {
  id: parsePlayerId("30919783"),
  slug: "gerrard",
  name: "Steven Gerrard",
  cardName: "Gerrard",
  rating: 121,
  position: "CM",
  altPositions: ["CDM"],
  programId: "PROGRAM_ICONS",
  programName: "Champions Icon Player",
  clubName: "Icons",
  nationName: "England",
  leagueName: "Icons",
  auctionable: true,
  foot: "Right",
  weakFoot: "4",
  skillMovesLevel: "4",
  heightCm: 183,
  weightKg: 83,
  workRateAtt: "High",
  workRateDef: "High",
  stats: [
    { key: "avg1", label: "PAC", value: 148 },
    { key: "acc", label: "Acceleration", value: 147 },
    { key: "spd", label: "Sprint Speed", value: 149 },
  ],
  totalStats: 296,
  traits: [{ id: "1", name: "Long Shot Taker" }],
  playStyles: [{ id: "101", level: 2, name: "Power Shot" }],
  skills: [],
  relatedCardIds: [],
  availableImageKinds: ["background", "card", "flag", "club", "league"],
  nameColor: "#FFFFFF",
  fetchedAt: 1700000000000,
  parseVersion: 2,
};

describe("vn-overrides", () => {
  it("applies programOvrOffsets idempotently using vnBaseRating", () => {
    const offsets = { PROGRAM_RV27: -1 };
    // First apply: Global 124 -> VN 123, saves vnBaseRating = 124
    const first = resolveTargetVnRating({
      currentRating: 124,
      vnBaseRating: null,
      programId: "PROGRAM_ICONS",
      eventProgramId: "PROGRAM_RV27",
      programOvrOffsets: offsets,
    });
    expect(first).toEqual({ rating: 123, vnBaseRating: 124 });

    // Second apply: stays 123 (does NOT drop to 122!)
    const second = resolveTargetVnRating({
      currentRating: first.rating,
      vnBaseRating: first.vnBaseRating,
      programId: "PROGRAM_ICONS",
      eventProgramId: "PROGRAM_RV27",
      programOvrOffsets: offsets,
    });
    expect(second).toEqual({ rating: 123, vnBaseRating: 124 });

    // Explicit per-player override beats program offset
    const explicit = resolveTargetVnRating({
      currentRating: 122,
      vnBaseRating: 122,
      programId: "PROGRAM_SS27",
      eventProgramId: null,
      programOvrOffsets: { PROGRAM_SS27: -1 },
      explicitRating: 123,
    });
    expect(explicit).toEqual({ rating: 123, vnBaseRating: 122 });
  });

  it("merges stat overrides cleanly and expands pairId + hiddenPlayerIds", () => {
    const merged = mergeStatOverrides(SAMPLE_GERRARD.stats, {
      avg1: 152,
      acc: 151,
      fin: 150,
    });
    expect(merged.find((s) => s.key === "avg1")?.value).toBe(152);
    expect(merged.find((s) => s.key === "acc")?.value).toBe(151);
    expect(merged.find((s) => s.key === "spd")?.value).toBe(149);
    expect(merged.find((s) => s.key === "fin")).toEqual({
      key: "fin",
      label: "Finishing",
      value: 150,
    });

    const cfg = parseVnOverridesConfig(`{
      // JSON5 comments supported
      programOvrOffsets: { PROGRAM_RV27: -1 },
      playerOverrides: {
        "24055985": { rating: 123, auctionable: true, pairId: "24055986" },
      },
      hiddenPlayerIds: ["19999999"],
    }`);
    const expanded = expandPlayerOverrides(cfg);
    expect(expanded.get("24055985")?.rating).toBe(123);
    expect(expanded.get("24055986")?.rating).toBe(123);
    expect(expanded.get("24055986")?.auctionable).toBe(false);
    expect(expanded.get("19999999")?.hidden).toBe(true);
  });

  it("clones an existing player when building a VN-exclusive custom card like 30917009 Gerrard", () => {
    const cfg = parseVnOverridesConfig(`{
      customPlayers: [
        {
          id: "30917009",
          slug: "gerrard",
          cloneFromId: "30919783",
          rating: 123,
          programName: "Premier Legends Match Icon Player",
          stats: { avg1: 153, acc: 152 },
          images: { cloneArtFromId: "30919783", compositeFile: "data/vn-art/30917009.png" },
        },
      ],
    }`);
    const custom = buildCustomVnPlayer(
      cfg.customPlayers[0]!,
      SAMPLE_GERRARD,
      ["composite", "flag", "club"],
      1750000000000,
    );
    expect(custom.id).toBe("30917009");
    expect(custom.name).toBe("Steven Gerrard");
    expect(custom.rating).toBe(123);
    expect(custom.position).toBe("CM");
    expect(custom.nationName).toBe("England");
    expect(custom.clubName).toBe("Icons");
    expect(custom.heightCm).toBe(183);
    expect(custom.programName).toBe("Premier Legends Match Icon Player");
    expect(custom.availableImageKinds).toEqual(["composite", "flag", "club"]);
    expect(custom.stats.find((s) => s.key === "avg1")?.value).toBe(153);
    expect(custom.stats.find((s) => s.key === "spd")?.value).toBe(149);
  });

  it("normalizes and overrides playStyles (gold above silver) and traits", () => {
    const styles = normalizePlayStyles([
      { id: "1880083842", level: 1, name: "Bruiser" },
      { id: "12683081", level: 2, name: "Precision Header" },
      { id: "1880083842", level: 2, name: "Bruiser" },
    ]);
    expect(styles).toEqual([
      { id: "12683081", level: 2, name: "Precision Header" },
      { id: "1880083842", level: 2, name: "Bruiser" },
    ]);

    const traits = normalizeTraits([
      { id: "13", name: "Finesse Shot" },
      { id: "13", key: "traits_title_13", name: "Finesse Shot" },
      { id: "7", name: "Dives Into Tackles" },
    ]);
    expect(traits).toEqual([
      { id: "13", key: "traits_title_13", name: "Finesse Shot" },
      { id: "7", name: "Dives Into Tackles" },
    ]);

    const cfg = parseVnOverridesConfig(`{
      playerOverrides: {
        "24055985": {
          rating: 122,
          playStyles: [
            { id: "12683081", level: 2, name: "Precision Header" },
            { id: "1880083842", level: 1, name: "Bruiser" },
          ],
          traits: [{ id: "13", name: "Finesse Shot" }],
          pairId: "24055986",
        },
      },
    }`);
    const expanded = expandPlayerOverrides(cfg);
    expect(expanded.get("24055985")?.playStyles).toHaveLength(2);
    expect(expanded.get("24055986")?.playStyles).toHaveLength(2);
    expect(expanded.get("24055986")?.traits).toEqual([
      { id: "13", name: "Finesse Shot" },
    ]);
  });
});
