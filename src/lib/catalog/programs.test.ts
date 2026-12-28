import { describe, expect, it } from "vitest";
import {
  catalogProgramLogoSlugs,
  eventProgramIdFor,
  extractEventSubtitlePrefix,
  isFcmhubCatalogProgram,
  isTotwProgram,
  programEventLabel,
  programEventOrder,
  programLogoSlug,
  programLogoSrc,
  programLogoUpstreamUrl,
  sortProgramFacets,
} from "@/lib/catalog/programs";

describe("programEventLabel", () => {
  it("uses RenderZ event names for known PROGRAM_* ids", () => {
    expect(programEventLabel("PROGRAM_VTF26")).toBe("Siêu Sao Tiên Phong");
    expect(programLogoSrc("PROGRAM_VTF26")).toBe("/program-logos/VTF26.png");
    expect(programEventLabel("PROGRAM_POTM27_LIGUE1")).toBe("POTM 27 Ligue 1");
    expect(programEventLabel("PROGRAM_RV27")).toBe("Rivals");
    expect(programEventLabel("PROGRAM_POTM27_EPL")).toBe("POTM 27 EPL");
    expect(programEventLabel("PROGRAM_POTM27_BUNDESLIGA")).toBe("POTM 27 BUNDESLIGA");
    expect(programEventLabel("PROGRAM_POTM27_SERIEA")).toBe("POTM 27 SERIE A");
    expect(programEventLabel("PROGRAM_STREETSTARS27")).toBe("Street Stars");
    expect(programEventLabel("PROGRAM_POTM27_LALIGA")).toBe("POTM 27 LALIGA");
    expect(programEventLabel("PROGRAM_SCREAMTEAM27")).toBe("Scream Team");
    expect(programEventLabel("PROGRAM_BD27")).toBe("Ballon d'Or");
    expect(programEventLabel("PROGRAM_TOTW27")).toBe("Team of the Week");
    expect(programEventLabel("PROGRAM_UB27")).toBe("Unbreakable");
    expect(programEventLabel("PROGRAM_HOFS")).toBe("Classics");
    expect(programEventLabel("PROGRAM_ANN27")).toBe("3rd Anniversary");
    expect(programEventLabel("PROGRAM_NUMERO26")).toBe("Numero");
    expect(programEventLabel("PROGRAM_GC26")).toBe("Game Changer");
    expect(programEventLabel("PROGRAM_RTAC26")).toBe("Road to AFC");
    expect(programEventLabel("PROGRAM_CHAMPIONS26")).toBe("Champions");
    expect(programEventLabel("PROGRAM_SUMMERSPECIAL")).toBe("Summer Special");
    expect(programEventLabel("PROGRAM_RECORDHOLDERS")).toBe("Record Holders");
    expect(programEventLabel("PROGRAM_TWG26")).toBe("The World's Game 26");
    expect(programEventLabel("PROGRAM_CAPPED_LEGENDS_26")).toBe("Capped Legends");
    expect(programEventLabel("PROGRAM_OUTSTANDING26")).toBe("Outstanding");
    expect(programEventLabel("PROGRAM_TOTY26")).toBe("TOTY 26");
    expect(programEventLabel("PROGRAM_ICONS")).toBe("Icons");
    expect(programEventLabel("PROGRAM_HEROS8")).toBe("Heroes");
    expect(programEventLabel("FC_BASE_GOLD")).toBe("FC Base Gold Player");
    expect(programEventLabel("FC_BASE_SILVER")).toBe("FC Base Silver Player");
    expect(programEventLabel("PROGRAM_MOMENT25")).toBe("Moments 25");
  });
});

describe("programLogoSrc", () => {
  it("maps catalog aliases to origin-served logo paths", () => {
    expect(programLogoSrc("PROGRAM_SCREAMTEAM27")).toBe(
      "/program-logos/SCREAMTEAM27.png",
    );
    expect(programLogoSrc("PROGRAM_BD27")).toBe("/program-logos/BD27.png");
    expect(programLogoSrc("PROGRAM_TOTW27")).toBe("/program-logos/TOTW27.png");
    expect(programLogoSrc("PROGRAM_UB27")).toBe("/program-logos/UB27.png");
    expect(programLogoSrc("PROGRAM_HOFS")).toBe("/program-logos/HOFS.png");
    expect(programLogoSrc("PROGRAM_ANN27")).toBe("/program-logos/ANN27.png");
    expect(programLogoSrc("PROGRAM_NUMERO26")).toBe("/program-logos/NUMERO26.png");
    expect(programLogoSrc("PROGRAM_GC26")).toBe("/program-logos/GC26.png");
    expect(programLogoSrc("PROGRAM_RECORDHOLDERS")).toBe(
      "/program-logos/RECORDHOLDERS26.png",
    );
    expect(programLogoSrc("FUTURESTARS")).toBe("/program-logos/FS26.png");
    expect(programLogoSrc("PROGRAM_RAMADAN")).toBe("/program-logos/RA26.png");
    expect(programLogoSrc("GINGA")).toBe("/program-logos/GINGA26.png");
    expect(programLogoSrc("FLASHBACK")).toBe("/program-logos/FLASHBACK26.png");
    expect(programLogoSrc("TOPDUOS")).toBe("/program-logos/TOPDUOS26.png");
    expect(programLogoSrc("RECORDBREAKERS")).toBe("/program-logos/RB26.png");
    expect(programLogoSrc("HOLIDAY")).toBe("/program-logos/WINTERHOLIDAY26.png");
    expect(programLogoSrc("FESTIVEFIXTURES")).toBe("/program-logos/EPL26_FF.png");
    expect(programLogoSrc("CAPPEDLEGENDS")).toBe(
      "/program-logos/CAPPED_LEGENDS_26.png",
    );
    expect(programLogoSrc("PROGRAM_ICONS")).toBe("/program-logos/ICONS.png");
    expect(programLogoSrc("PROGRAM_HEROS8")).toBe("/program-logos/HEROS8.png");
    expect(programLogoSrc("PROGRAM_MOMENT25")).toBe("/program-logos/MOMENT25.png");
    expect(programLogoSrc("SONGKRAN")).toBe("/program-logos/SONGKRAN26.png");
  });

  it("puts an unknown event ahead of the hardcoded list", () => {
    expect(programEventOrder("PROGRAM_NEWPROMO28")).toBeLessThan(
      programEventOrder("PROGRAM_TOTW27"),
    );
  });

  it("falls back to an allowlisted PROGRAM_ slug when unknown", () => {
    expect(programLogoSrc("PROGRAM_NEWPROMO26")).toBe(
      "/program-logos/NEWPROMO26.png",
    );
    expect(programLogoSrc("PROGRAM_bad-slug")).toBeUndefined();
    expect(programLogoSrc("../etc/passwd")).toBeUndefined();
    expect(programLogoUpstreamUrl("NEWPROMO26")).toBe(
      "https://images-v2-unsigned.renderz.app/programlogos_23_NEWPROMO26",
    );
  });

  it("resolves catalog slugs for events whose PNG is not in public yet", () => {
    expect(programLogoSlug("PROGRAM_TOTW26")).toBe("TOTW26");
    expect(programLogoSlug("PROGRAM_ANS26")).toBe("ANS26");
    expect(programLogoSlug("PROGRAM_GE26")).toBe("GE26");
    expect(programLogoSlug("PROGRAM_BO26")).toBe("BO26");
    expect(programLogoSlug("FC_BASE_GOLD")).toBeUndefined();
    expect(programLogoSlug("FC_BASE_SILVER")).toBeUndefined();
    expect(programLogoSrc("FC_BASE_GOLD")).toBeUndefined();
    expect(catalogProgramLogoSlugs()).toEqual(
      expect.arrayContaining([
        "TOTW26",
        "ANS26",
        "ANN26",
        "UCL26",
        "FV26",
        "GE26",
        "SONGKRAN26",
        "BO26",
        "CL26",
        "TOTW27",
      ]),
    );
  });
});

describe("eventProgramIdFor", () => {
  const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

  it("maps Icon, Hero and Classic cards to their event", () => {
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Scream Team Icon Player" }),
    ).toBe("PROGRAM_SCREAMTEAM27");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_HEROS8", programName: "Scream Team Hero Player" }),
    ).toBe("PROGRAM_SCREAMTEAM27");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_HOFS", programName: "Scream Team Classic Player" }),
    ).toBe("PROGRAM_SCREAMTEAM27");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Team of The Year Icons Player" }),
    ).toBe("PROGRAM_TOTY24");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "UEFA Dreamchasers Icon Player" }),
    ).toBe("PROGRAM_UCL26");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Capped Legends Icon Player" }),
    ).toBe("PROGRAM_CAPPED_LEGENDS_26");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Siêu Sao Tiên Phong · Biểu Tượng" }),
    ).toBe("PROGRAM_VTF26");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_HEROS8", programName: "Siêu Sao Tiên Phong · Anh Hùng" }),
    ).toBe("PROGRAM_VTF26");
  });

  it("prefers the longest event name", () => {
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Ballon d'Or 25 Icons Player" }),
    ).toBe("PROGRAM_BALLONDOR25");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Ballon d'Or 26 Nominated Icon Player" }),
    ).toBe("PROGRAM_BO26");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Ballon d'Or Icon Player" }),
    ).toBe("PROGRAM_BD27");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Día De Muertos 25 Icons Player" }),
    ).toBe("PROGRAM_DDLM25");
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Día de Muertos Icon Player" }),
    ).toBe("PROGRAM_DDLM24");
  });

  it("splits reused names by when the card was added", () => {
    const libertadores = (addedAt: number) =>
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "CONMEBOL Libertadores Icon Player",
        addedAt,
      });
    expect(libertadores(at("2026-10-14"))).toBe("PROGRAM_CL27");
    expect(libertadores(at("2025-10-01"))).toBe("PROGRAM_CL26");
    expect(libertadores(at("2024-10-16"))).toBe("PROGRAM_CONMEBOLLIBERTADORES25");
    expect(libertadores(at("2023-10-01"))).toBe("PROGRAM_CL24");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "Rivals Icon Player",
        addedAt: at("2026-11-18"),
      }),
    ).toBe("PROGRAM_RV27");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_HEROS8",
        programName: "Rivals Hero Player",
        addedAt: at("2026-11-18"),
      }),
    ).toBe("PROGRAM_RV27");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "Rivals Icon Player",
        addedAt: at("2024-01-15"),
      }),
    ).toBe("PROGRAM_RIVALS24");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "Winter Wonders 27 Premium Icon Player",
        addedAt: at("2026-12-17"),
      }),
    ).toBe("PROGRAM_WW27");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_HEROS8",
        programName: "Winter Wonders 27 Premium Hero Player",
        addedAt: at("2026-12-17"),
      }),
    ).toBe("PROGRAM_WW27");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_HOFS",
        programName: "Winter Wonders 27 Premium Classic Player",
        addedAt: at("2026-12-17"),
      }),
    ).toBe("PROGRAM_WW27");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "Winter Wonders 25 Icons Player",
        addedAt: at("2024-12-20"),
      }),
    ).toBe("PROGRAM_WINTER25");
    expect(
      eventProgramIdFor({
        programId: "PROGRAM_ICONS",
        programName: "Street Stars Icon Player",
      }),
    ).toBe("PROGRAM_STREETSTARS27");
  });

  it("extracts normalized event subtitle prefixes for dynamic matching", () => {
    expect(
      extractEventSubtitlePrefix("Winter Wonders 27 Premium Icon Player"),
    ).toBe("winter wonders 27");
    expect(
      extractEventSubtitlePrefix("Winter Wonders 27 Premium Player"),
    ).toBe("winter wonders 27");
    expect(extractEventSubtitlePrefix("Winter Wonders 27 Player")).toBe(
      "winter wonders 27",
    );
    expect(extractEventSubtitlePrefix("Shapeshifters Hero Player")).toBe(
      "shapeshifters",
    );
    expect(extractEventSubtitlePrefix("Prime Icon Player")).toBeNull();
    expect(extractEventSubtitlePrefix("FC Base Gold Player")).toBeNull();
  });

  it("leaves event cards, generic Icons and cards without a program alone", () => {
    expect(
      eventProgramIdFor({ programId: "PROGRAM_SCREAMTEAM27", programName: "Scream Team Player" }),
    ).toBeUndefined();
    expect(
      eventProgramIdFor({ programName: "Scream Team Squawkzilla Player" }),
    ).toBeUndefined();
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "Prime Icon Player" }),
    ).toBeUndefined();
    expect(
      eventProgramIdFor({ programId: "PROGRAM_ICONS", programName: "1963 Ballon d'Or Winner Icon Player" }),
    ).toBeUndefined();
    expect(eventProgramIdFor({ programId: "PROGRAM_ICONS" })).toBeUndefined();
  });
});

describe("sortProgramFacets", () => {
  it("orders like the RenderZ Program / Event list (newest first)", () => {
    const sorted = sortProgramFacets([
      { value: "PROGRAM_TWG26", count: 800 },
      { value: "PROGRAM_HEROS8", count: 400 },
      { value: "PROGRAM_NUMERO26", count: 50 },
      { value: "PROGRAM_ICONS", count: 900 },
      { value: "PROGRAM_BD27", count: 6 },
      { value: "PROGRAM_TOTW27", count: 10 },
      { value: "PROGRAM_ANN27", count: 20 },
      { value: "PROGRAM_CHAMPIONS26", count: 200 },
      { value: "PROGRAM_GC26", count: 40 },
    ]);
    expect(sorted.map((row) => row.value)).toEqual([
      "PROGRAM_BD27",
      "PROGRAM_TOTW27",
      "PROGRAM_ANN27",
      "PROGRAM_NUMERO26",
      "PROGRAM_GC26",
      "PROGRAM_CHAMPIONS26",
      "PROGRAM_TWG26",
      "PROGRAM_ICONS",
      "PROGRAM_HEROS8",
    ]);
    expect(programEventOrder("PROGRAM_SCREAMTEAM27")).toBeLessThan(
      programEventOrder("PROGRAM_BD27"),
    );
    expect(programEventOrder("PROGRAM_BD27")).toBeLessThan(
      programEventOrder("PROGRAM_TOTW27"),
    );
    expect(programEventOrder("PROGRAM_TOTW27")).toBeLessThan(
      programEventOrder("PROGRAM_NUMERO26"),
    );
    expect(programEventOrder("PROGRAM_CL27")).toBeLessThan(
      programEventOrder("PROGRAM_VTF26"),
    );
    expect(programEventOrder("PROGRAM_VTF26")).toBeLessThan(
      programEventOrder("PROGRAM_STELLAR27"),
    );
    expect(programEventOrder("PROGRAM_NUMERO26")).toBeLessThan(
      programEventOrder("PROGRAM_TWG26"),
    );
    expect(programEventOrder("PROGRAM_MOMENT25")).toBeLessThan(
      programEventOrder("PROGRAM_ICONS"),
    );
    expect(programEventOrder("PROGRAM_HEROS8")).toBeLessThan(
      programEventOrder("FC_BASE_GOLD"),
    );
    expect(programEventOrder("FC_BASE_GOLD")).toBeLessThan(
      programEventOrder("FC_BASE_SILVER"),
    );
  });
});

describe("FCMHub catalog program filtering", () => {
  it("keeps programs present on vn.fcmhub.com/programs and hides RenderZ-only extras", () => {
    expect(isFcmhubCatalogProgram("PROGRAM_WW27")).toBe(true);
    expect(isFcmhubCatalogProgram("PROGRAM_ICONS")).toBe(true);
    expect(isFcmhubCatalogProgram("PROGRAM_VTF26")).toBe(true);

    expect(isFcmhubCatalogProgram("PROGRAM_POTM27_EPL")).toBe(false);
    expect(isFcmhubCatalogProgram("PROGRAM_TOTW27")).toBe(false);
    expect(isFcmhubCatalogProgram("PROGRAM_FV26")).toBe(false);
    expect(isFcmhubCatalogProgram("PROGRAM_RTAC26")).toBe(false);
    expect(isFcmhubCatalogProgram("FC_BASE_GOLD")).toBe(false);

    // Live DB keys take precedence for brand-new future events
    const liveKeys = new Set(["TOTY27", "WW27"]);
    expect(isFcmhubCatalogProgram("PROGRAM_TOTY27", liveKeys)).toBe(true);
    expect(isFcmhubCatalogProgram("PROGRAM_SS27", liveKeys)).toBe(false);
  });

  it("identifies TOTW programs across seasons", () => {
    expect(isTotwProgram("PROGRAM_TOTW27")).toBe(true);
    expect(isTotwProgram("PROGRAM_TOTW26")).toBe(true);
    expect(isTotwProgram("PROGRAM_TOTW25")).toBe(true);
    expect(isTotwProgram("PROGRAM_TOTY26")).toBe(false);
    expect(isTotwProgram("PROGRAM_WW27")).toBe(false);
  });
});
