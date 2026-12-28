import { describe, expect, it } from "vitest";
import {
  DRAFT_CATALOG,
  draftBackgroundSrc,
  isDraftEndingSoonAt,
  listVisibleDrafts,
  partitionPoolAPlayers,
  sortDraftsForDisplay,
} from "@/lib/draft/catalog";
import { parsePlayerId, type PlayerSummary } from "@/lib/domain/player";

function mockPlayer(id: string, slug: string, rating: number): PlayerSummary {
  return {
    id: parsePlayerId(id),
    slug,
    name: slug,
    rating,
    altPositions: [],
    avgStats: [],
    playStyles: [],
    availableImageKinds: ["card"],
    fetchedAt: 0,
    parseVersion: 1,
  };
}

describe("draft catalog sorting & Pool A partitioning", () => {
  it("strictly orders Upcoming (startsAt asc) -> Active (startsAt desc, endsAt asc) -> Ended (endsAt desc)", () => {
    const sample = [
      {
        slug: "stellar-capricorn",
        programId: "PROGRAM_STELLAR27",
        titleEn: "Stellar Capricorn",
        titleVi: "Mở Thẻ Chòm Sao Ma Kết",
        startsAt: "2026-12-24T01:00:00Z",
        endsAt: "2027-01-21T01:00:00Z", // long 28-day active event
        poolA: [{ playerId: "1", ovr: 124 }],
      },
      {
        slug: "winter-wonders-d",
        programId: "PROGRAM_WW27",
        titleEn: "Winter Wonders D",
        titleVi: "Mở Thẻ Winter Wonders D",
        startsAt: "2027-01-03T01:00:00Z",
        endsAt: "2027-01-10T01:00:00Z",
        poolA: [{ playerId: "2", ovr: 124 }],
      },
      {
        slug: "winter-wonders-b",
        programId: "PROGRAM_WW27",
        titleEn: "Winter Wonders B",
        titleVi: "Mở Thẻ Winter Wonders B",
        startsAt: "2026-12-27T01:00:00Z",
        endsAt: "2027-01-03T01:00:00Z",
        poolA: [{ playerId: "3", ovr: 124 }],
      },
      {
        slug: "winter-wonders-a",
        programId: "PROGRAM_WW27",
        titleEn: "Winter Wonders A",
        titleVi: "Mở Thẻ Winter Wonders A",
        startsAt: "2026-12-24T01:00:00Z",
        endsAt: "2026-12-31T01:00:00Z",
        poolA: [{ playerId: "4", ovr: 124 }],
      },
      {
        slug: "rivals-h",
        programId: "PROGRAM_RV27",
        titleEn: "Rivals H",
        titleVi: "Mở Thẻ Rivals H",
        startsAt: "2026-12-20T01:00:00Z",
        endsAt: "2026-12-27T01:00:00Z",
        poolA: [{ playerId: "5", ovr: 124 }],
      },
      {
        slug: "rivals-f",
        programId: "PROGRAM_RV27",
        titleEn: "Rivals F",
        titleVi: "Mở Thẻ Rivals F",
        startsAt: "2026-12-13T01:00:00Z",
        endsAt: "2026-12-20T01:00:00Z",
        poolA: [{ playerId: "6", ovr: 124 }],
      },
      {
        slug: "rivals-g",
        programId: "PROGRAM_RV27",
        titleEn: "Rivals G",
        titleVi: "Mở Thẻ Rivals G",
        startsAt: "2026-12-17T01:00:00Z",
        endsAt: "2026-12-24T01:00:00Z",
        poolA: [{ playerId: "7", ovr: 124 }],
      },
    ];

    const dec25 = Date.parse("2026-12-25T06:00:00Z");
    const sorted = sortDraftsForDisplay(sample, dec25);
    expect(sorted.map((d) => d.slug)).toEqual([
      // 1. Upcoming (soonest-opening first: B -> D)
      "winter-wonders-b",
      "winter-wonders-d",
      // 2. Active (Stellar Capricorn never jumps above Upcoming!)
      "winter-wonders-a",
      "stellar-capricorn",
      "rivals-h",
      // 3. Ended (most recently ended first: G -> F)
      "rivals-g",
      "rivals-f",
    ]);
  });

  it("listVisibleDrafts keeps Upcoming -> Active order and excludes Ended", () => {
    const dec18 = Date.parse("2026-12-18T00:00:00Z");
    const visible = listVisibleDrafts(DRAFT_CATALOG, dec18);
    expect(visible.map((d) => d.slug)).toEqual([
      // Upcoming on Dec 18 (starts Dec 20)
      "rivals-h",
      "shapeshifters-b",
      // Active on Dec 18 (started Dec 17 -> Dec 13 -> Dec 10)
      "rivals-g",
      "shapeshifters-a",
      "rivals-f",
      "stellar-sagittarius",
    ]);
  });

  it("identifies ending-soon (<= 48h) active drafts", () => {
    const draft = {
      slug: "weekly",
      programId: "PROGRAM_RV27",
      titleEn: "Weekly Draft",
      titleVi: "Mở Thẻ Tuần",
      startsAt: "2026-12-20T01:00:00Z",
      endsAt: "2026-12-27T01:00:00Z",
      poolA: [{ playerId: "1", ovr: 124 }],
    };

    expect(isDraftEndingSoonAt(draft, Date.parse("2026-12-24T01:00:00Z"))).toBe(false);
    expect(isDraftEndingSoonAt(draft, Date.parse("2026-12-25T03:00:00Z"))).toBe(true);
  });

  it("partitions single top-OVR star from lower-OVR Pool A cards regardless of input order", () => {
    const players = [
      mockPlayer("101", "maguire", 122),
      mockPlayer("102", "akinfenwa", 123),
      mockPlayer("103", "fellaini", 123),
      mockPlayer("104", "neuer", 122),
      mockPlayer("105", "gerrard", 124),
    ];

    const result = partitionPoolAPlayers(players);
    expect(result.headlineOvr).toBe(124);
    expect(result.headlinePlayers.map((p) => p.slug)).toEqual(["gerrard"]);
    expect(result.subPlayers.map((p) => p.slug)).toEqual([
      "akinfenwa",
      "fellaini",
      "maguire",
      "neuer",
    ]);
  });

  it("partitions a 9-card draft with 3 tied top-OVR stars and 6 lower-OVR Pool A cards", () => {
    const players = [
      mockPlayer("201", "top1", 125),
      mockPlayer("202", "top2", 125),
      mockPlayer("203", "top3", 125),
      mockPlayer("204", "sub1", 124),
      mockPlayer("205", "sub2", 124),
      mockPlayer("206", "sub3", 124),
      mockPlayer("207", "sub4", 123),
      mockPlayer("208", "sub5", 123),
      mockPlayer("209", "sub6", 123),
    ];

    const result = partitionPoolAPlayers(players);
    expect(result.headlineOvr).toBe(125);
    expect(result.headlinePlayers).toHaveLength(3);
    expect(result.subPlayers).toHaveLength(6);
  });

  it("maps FCMHub poster URLs to the same-origin draft-bg proxy route", () => {
    expect(
      draftBackgroundSrc(
        "https://vn.fcmhub.com/media/poster/ww27-background.6185ae6f71.jpg",
      ),
    ).toBe("/api/images/draft-bg/media/poster/ww27-background.6185ae6f71.jpg");
    expect(draftBackgroundSrc("/draft-backgrounds/ww27.jpg")).toBe(
      "/draft-backgrounds/ww27.jpg",
    );
    expect(draftBackgroundSrc("https://evil.example.com/bg.jpg")).toBeUndefined();
    expect(draftBackgroundSrc(undefined)).toBeUndefined();
  });
});
