import { describe, expect, it } from "vitest";
import {
  formatProgramFacetLabel,
  PLAYER_SORT_OPTIONS,
  POSITION_PITCH_ROWS,
  positionPitchRows,
  quickNavProgramFacets,
  toggleListValue,
} from "@/components/players/player-filter-shared";

describe("player-filter-shared", () => {
  it("lists highest rating as the default sort option", () => {
    expect(PLAYER_SORT_OPTIONS[0]).toEqual({
      value: "rating_desc",
      label: "Highest rating",
    });
  });

  it("toggles facet values", () => {
    expect(toggleListValue(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleListValue(["a", "b"], "a")).toEqual(["b"]);
  });

  it("humanizes PROGRAM_ ids", () => {
    expect(formatProgramFacetLabel("PROGRAM_TOTY26")).toBe("TOTY 26");
    expect(formatProgramFacetLabel("CHAMPIONS26")).toBe("Champions");
  });

  it("lays out positions in FCMHub 6-row tactical pitch order", () => {
    expect(POSITION_PITCH_ROWS).toEqual([
      ["LW", "ST", "CF", "RW"],
      ["LM", "CAM", "RM"],
      ["CM", "CDM"],
      ["LWB", "RWB"],
      ["LB", "CB", "RB"],
      ["GK"],
    ]);
  });

  it("appends unknown facet positions in an extra row below GK", () => {
    const rows = positionPitchRows(["ST", "SW", "ST"]);
    expect(rows.at(-1)).toEqual(["SW"]);
    expect(rows).toHaveLength(POSITION_PITCH_ROWS.length + 1);
  });

  it("excludes TOTW and cross-event pools from quick-nav programs while keeping newest-first order", () => {
    const result = quickNavProgramFacets([
      { value: "PROGRAM_RV27", count: 275 },
      { value: "PROGRAM_ICONS", count: 900 },
      { value: "PROGRAM_TOTW27", count: 197 },
      { value: "PROGRAM_TOTW26", count: 120 },
      { value: "PROGRAM_WW27", count: 140 },
      { value: "PROGRAM_HEROS8", count: 300 },
      { value: "PROGRAM_HOFS", count: 36 },
      { value: "PROGRAM_SS27", count: 112 },
    ]);
    expect(result.map((option) => option.value)).toEqual([
      "PROGRAM_WW27",
      "PROGRAM_SS27",
      "PROGRAM_RV27",
    ]);
  });
});
