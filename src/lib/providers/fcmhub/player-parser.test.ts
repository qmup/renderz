import { describe, expect, it } from "vitest";
import {
  fcmhubProgramSlugToId,
  parseFcmhubCard,
  parseFcmhubProgramSitemapXml,
} from "@/lib/providers/fcmhub/player-parser";

describe("fcmhub player parser", () => {
  it("maps FCMHub program slugs including hyphens and VN aliases", () => {
    expect(fcmhubProgramSlugToId("ww27")).toBe("PROGRAM_WW27");
    expect(fcmhubProgramSlugToId("bdr27")).toBe("PROGRAM_BD27");
    expect(fcmhubProgramSlugToId("vtf26")).toBe("PROGRAM_VTF26");
    expect(fcmhubProgramSlugToId("vj26")).toBe("PROGRAM_VJ26");
    expect(fcmhubProgramSlugToId("capped-legends-26")).toBe(
      "PROGRAM_CAPPED_LEGENDS_26",
    );
    expect(fcmhubProgramSlugToId("v-allstar")).toBe("PROGRAM_V_ALLSTAR");
  });

  it("parses an outfield card with canonical PlayStyles, Traits, VN OVR, stats, prices, and art", () => {
    const parsed = parseFcmhubCard(
      {
        id: "24055978",
        playerId: "192119",
        name: "Courtois",
        aliases: ["Thibaut Courtois", "Courtois"],
        slug: "courtois",
        position: "ST",
        alternatePositions: ["LW"],
        ovr: 123,
        program: "ss27",
        nation: "Belgium",
        club: "Real Madrid",
        league: "LALIGA EA SPORTS",
        foot: "Left",
        weakFoot: 3,
        skillMoves: 3,
        height: 200,
        workRates: "High/Medium",
        tradeable: false,
        skillTree: "462",
        stats: { PAC: 151, SHO: 156, PAS: 151, DRI: 142, DEF: 96, PHY: 150 },
        profile: {
          weightKg: 96,
          birthDate: "1992/5/11",
          attributes: {
            acceleration: 153,
            sprintSpeed: 149,
            finishing: 158,
            interceptions: 95,
            stamina: 72,
          },
          traitDetails: [
            {
              id: "power-header",
              name: "Power Header",
              icon: "/media/traits/power-header.a2dd7dc71b.png",
            },
          ],
          playstyleDetails: [
            {
              id: "clinical-finisher",
              name: "Clinical Finisher",
              nativeLevel: 2,
              description: "Accurate close-range shots.\nLvl 1: ...",
              icon: "/media/playstyles/clinical-finisher-2.1fe203b065.png",
            },
          ],
        },
        art: {
          background: "/media/backgrounds/ss27-1224.691cb85c54.png",
          player: "/media/players/192119.f401f1af6e.png",
          labels: {
            name: { color: "#ffffff" },
            rating: { color: "#fff1a5" },
            position: { color: "#fff1a5" },
          },
        },
        logos: {
          nation: "/media/nations/belgium.7658d98664.png",
          club: "/media/clubs/real-madrid.96b92f8d98.png",
          league: "/media/leagues/laliga-ea-sports.a87da61e4c.png",
        },
        economy: {
          purchase: { amount: 55005 },
          sell: { amount: 10800 },
        },
      },
      { fetchedAt: 1_700_000_000_000 },
    );

    expect(parsed).not.toBeNull();
    const { player, assets, skillTreeId, footballerId } = parsed!;
    expect(player.id).toBe("24055978");
    expect(player.name).toBe("Thibaut Courtois");
    expect(player.cardName).toBe("Courtois");
    expect(player.rating).toBe(123);
    expect(player.programId).toBe("PROGRAM_SS27");
    expect(player.foot).toBe("Common_Left");
    expect(player.weakFoot).toBe("(3) ★★★");
    expect(player.skillMovesLevel).toBe("(3) ★★★");
    expect(player.workRateAtt).toBe("PlayerInfo_WorkRate_High");
    expect(player.workRateDef).toBe("PlayerInfo_WorkRate_Med");
    expect(player.birthday).toBe("11 May 1992");
    expect(player.starSigningsBuy).toBe(55005);
    expect(player.starSigningsSell).toBe(10800);
    expect(player.ratingColor).toBe("#FFF1A5");
    expect(player.playStyles[0]).toMatchObject({
      id: "1181482826",
      key: "PLAYSTYLE_CLINICAL_FINISHER",
      name: "Clinical Finisher",
      level: 2,
    });
    expect(player.traits[0]).toMatchObject({
      id: "22",
      key: "traits_title_22",
      name: "Power Header",
    });
    expect(player.stats).toEqual(
      expect.arrayContaining([
        { key: "avg3", value: 151 },
        { key: "awr", value: 95 },
        { key: "fin", value: 158 },
      ]),
    );
    expect(skillTreeId).toBe("462");
    expect(footballerId).toBe("192119");
    expect(assets.map((a) => a.kind)).toEqual(
      expect.arrayContaining([
        "card",
        "background",
        "flag",
        "club",
        "league",
        "playstyle-1181482826-l2",
        "trait-22",
      ]),
    );
  });

  it("maps GK cards to GK avg1..avg5 from gkDiving..gkKicking and resolves Icon event programs", () => {
    const parsed = parseFcmhubCard({
      id: "30922048",
      playerId: "190053",
      name: "Schmeichel",
      aliases: ["Peter Schmeichel", "Schmeichel"],
      slug: "schmeichel",
      position: "GK",
      ovr: 123,
      program: "icons",
      club: "Icons",
      league: "Icons",
      nation: "Denmark",
      stats: { PAC: 88, SHO: 36, PAS: 116, DRI: 123, DEF: 99, PHY: 143 },
      profile: {
        attributes: {
          gkDiving: 165,
          gkPositioning: 164,
          gkHandling: 162,
          gkReflexes: 166,
          gkKicking: 159,
        },
      },
      art: {
        background: "/media/backgrounds/fmv-vtf26-1008.bbc231e7a5.png",
        player: "/media/players/190053.d2fa045cad.png",
      },
    });

    expect(parsed).not.toBeNull();
    expect(parsed!.player.programId).toBe("PROGRAM_ICONS");
    expect(parsed!.eventProgramId).toBe("PROGRAM_VTF26");
    expect(parsed!.player.programName).toBe("Siêu Sao Tiên Phong Icon Player");
    expect(parsed!.player.stats).toEqual(
      expect.arrayContaining([
        { key: "avg1", value: 165 },
        { key: "avg2", value: 164 },
        { key: "avg3", value: 162 },
        { key: "avg4", value: 166 },
        { key: "avg5", value: 159 },
        { key: "avg6", value: 143 },
      ]),
    );
  });

  it("distinguishes Heroes and Classics from Icons when FCMHub sets league to Icons", () => {
    const hero = parseFcmhubCard(
      {
        id: "30925107",
        playerId: "248330",
        name: "Ginola",
        aliases: ["David Ginola", "Ginola"],
        slug: "ginola",
        position: "LM",
        ovr: 123,
        program: "ww27",
        club: "Hero - Mobile",
        league: "Icons",
        nation: "France",
        stats: { PAC: 158, SHO: 151, PAS: 147, DRI: 157, DEF: 92, PHY: 138 },
      },
      { contextEventProgramId: "PROGRAM_WW27" },
    );
    expect(hero).not.toBeNull();
    expect(hero!.player.programId).toBe("PROGRAM_HEROS8");
    expect(hero!.eventProgramId).toBe("PROGRAM_WW27");
    expect(hero!.player.programName).toBe("Winter Wonders 27 Hero Player");

    const classic = parseFcmhubCard(
      {
        id: "30925142",
        playerId: "200888",
        name: "Emenike",
        aliases: ["Emmanuel Emenike", "Emenike"],
        slug: "emenike",
        position: "ST",
        ovr: 120,
        program: "ww27",
        club: "Classics",
        league: "Icons",
        nation: "Nigeria",
        stats: { PAC: 155, SHO: 148, PAS: 120, DRI: 142, DEF: 78, PHY: 149 },
      },
      { contextEventProgramId: "PROGRAM_WW27" },
    );
    expect(classic).not.toBeNull();
    expect(classic!.player.programId).toBe("PROGRAM_HOFS");
    expect(classic!.eventProgramId).toBe("PROGRAM_WW27");
    expect(classic!.player.programName).toBe("Winter Wonders 27 Classic Player");
  });

  it("extracts program slugs from programs.xml sitemap", () => {
    const slugs = parseFcmhubProgramSitemapXml(`
      <urlset>
        <url><loc>https://vn.fcmhub.com/programs/ww27</loc></url>
        <url><loc>https://vn.fcmhub.com/programs/vtf26</loc></url>
      </urlset>
    `);
    expect(slugs).toEqual(["ww27", "vtf26"]);
  });
});
