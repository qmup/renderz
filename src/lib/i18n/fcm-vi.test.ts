import { describe, expect, it } from "vitest";
import {
  displayFootLabel,
  displayPlayStyleLabel,
  displaySkillLabel,
  displayTraitLabel,
  displayWorkRateLabel,
} from "@/lib/display";
import { groupDetailStats, statLabel } from "@/lib/stats";

describe("FC Mobile VN Vietnamese localization", () => {
  it("translates PlayStyles, Traits, Skill Moves/Nodes, Foot, and Work Rates in vi", () => {
    expect(
      displayPlayStyleLabel(
        { key: "PLAYSTYLE_AERIAL_DEFENSE", name: "Precision Header" },
        "vi",
      ),
    ).toBe("Chuyên Gia Không Chiến");
    expect(
      displayPlayStyleLabel(
        { key: "PLAYSTYLE_INTIMIDATOR", name: "Bruiser" },
        "vi",
      ),
    ).toBe("Cơ Bắp Thép");
    expect(
      displayPlayStyleLabel(
        { key: "PLAYSTYLE_FINESSE_SHOT", name: "Finesse Expert" },
        "vi",
      ),
    ).toBe("Chuyên Gia Cứa Lòng");
    expect(
      displayTraitLabel({ id: "13", key: "traits_title_13", name: "Finesse Shot" }, "vi"),
    ).toBe("Sút Xoáy");
    expect(
      displayTraitLabel({ id: "7", key: "traits_title_7", name: "Dives Into Tackles" }, "vi"),
    ).toBe("Thường Xuyên Xoạc Bóng");
    expect(displaySkillLabel("Lane Change", "vi")).toBe("La Croqueta");
    expect(displaySkillLabel("Advance Forward", "vi")).toBe("Tiền Đạo Cắm");
    expect(displaySkillLabel("SCORING", "vi")).toBe("Dứt Điểm");
    expect(displayFootLabel("Common_Right", "vi")).toBe("Phải");
    expect(displayFootLabel("Common_Left", "vi")).toBe("Trái");
    expect(displayWorkRateLabel("PlayerInfo_WorkRate_High", "vi")).toBe("Cao");
    expect(displayWorkRateLabel("PlayerInfo_WorkRate_Med", "vi")).toBe("Vừa");
    expect(displayWorkRateLabel("PlayerInfo_WorkRate_Low", "vi")).toBe("Thấp");
  });

  it("translates stat group names and 33 detailed stat labels in vi while preserving en defaults", () => {
    expect(statLabel("acc", "en")).toBe("Acceleration");
    expect(statLabel("acc", "vi")).toBe("Tăng Tốc");
    expect(statLabel("awr", "vi")).toBe("Truy Cản");
    expect(statLabel("gkd", "vi")).toBe("Thủ Môn Đổ Người");

    const outfield = groupDetailStats(
      [
        { key: "avg1", value: 140 },
        { key: "acc", value: 142 },
        { key: "spd", value: 138 },
      ],
      "ST",
      "vi",
    );
    expect(outfield[0]?.name).toBe("Tốc độ");
    expect(outfield[0]?.children.map((c) => c.label)).toEqual([
      "Tăng Tốc",
      "Tốc Độ Chạy",
    ]);

    const gk = groupDetailStats(
      [
        { key: "avg1", value: 145 },
        { key: "gkd", value: 145 },
      ],
      "GK",
      "vi",
    );
    expect(gk[0]?.name).toBe("Bay Người");
    expect(gk[0]?.children[0]?.label).toBe("Thủ Môn Đổ Người");
  });
});
