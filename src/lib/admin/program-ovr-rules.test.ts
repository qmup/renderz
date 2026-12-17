import { describe, expect, it } from "vitest";
import { matchProgramOvrRule } from "@/lib/admin/program-ovr-rules";

describe("matchProgramOvrRule", () => {
  const rules = new Map<string, number>([
    ["PROGRAM_RV27", -1],
    ["PROGRAM_ANN27", 1],
    ["PROGRAM_ICONS", -2],
    ["PROGRAM_ZERO", 0],
  ]);

  it("matches direct programId when eventProgramId is absent", () => {
    expect(
      matchProgramOvrRule(rules, { programId: "PROGRAM_ANN27" }),
    ).toEqual({ programId: "PROGRAM_ANN27", ovrOffset: 1 });
  });

  it("prefers eventProgramId over programId for Icon/Hero event cards", () => {
    expect(
      matchProgramOvrRule(rules, {
        programId: "PROGRAM_ICONS",
        eventProgramId: "PROGRAM_RV27",
      }),
    ).toEqual({ programId: "PROGRAM_RV27", ovrOffset: -1 });
  });

  it("falls back to programId when eventProgramId has no active rule", () => {
    expect(
      matchProgramOvrRule(rules, {
        programId: "PROGRAM_ICONS",
        eventProgramId: "PROGRAM_UNKNOWN",
      }),
    ).toEqual({ programId: "PROGRAM_ICONS", ovrOffset: -2 });
  });

  it("ignores zero-offset entries and returns null when unmatched", () => {
    expect(matchProgramOvrRule(rules, { programId: "PROGRAM_ZERO" })).toBeNull();
    expect(matchProgramOvrRule(rules, { programId: "PROGRAM_WW27" })).toBeNull();
    expect(matchProgramOvrRule(rules, {})).toBeNull();
  });
});
