import { describe, expect, it } from "vitest";
import {
  deriveEnglishDraftTitle,
  normalizeDraftSlug,
  normalizeVietnameseDraftTitle,
  parseFcmhubDraftsHtml,
} from "@/lib/draft/fcmhub-parser";

function buildMockTurboStreamHtml(routePayload: Record<string, unknown>): string {
  // Minimal flat React Router turbo-stream pool where index 0 is `{ loaderData: { "routes/drafts": routePayload } }`.
  const pool: unknown[] = [];
  const encode = (val: unknown): unknown => {
    if (val === undefined) return -5;
    if (val === null) return -7;
    if (typeof val !== "object") {
      const idx = pool.length;
      pool.push(val);
      return idx;
    }
    if (Array.isArray(val)) {
      const idx = pool.length;
      pool.push(null);
      pool[idx] = val.map((item) => encode(item));
      return idx;
    }
    const idx = pool.length;
    pool.push(null);
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const kIdx = pool.length;
      pool.push(k);
      obj[`_${kIdx}`] = encode(v);
    }
    pool[idx] = obj;
    return idx;
  };

  encode({ loaderData: { "routes/drafts": routePayload } });
  const streamLine = JSON.stringify(pool);
  return `<html><body><script>window.__reactRouterContext.streamController.enqueue(${JSON.stringify(`${streamLine}\n`)});</script></body></html>`;
}

describe("fcmhub drafts parser", () => {
  it("normalizes FCMHub slugs to clean backwards-compatible slugs", () => {
    expect(normalizeDraftSlug("rivals-draft-h-shmc")).toBe("rivals-h");
    expect(normalizeDraftSlug("winter-wonders-draft-a-163p")).toBe(
      "winter-wonders-a",
    );
    expect(normalizeDraftSlug("stellar-capricorn-draft-1kig")).toBe(
      "stellar-capricorn",
    );
    expect(normalizeDraftSlug("shapeshifters-draft-c-lfg8")).toBe(
      "shapeshifters-c",
    );
  });

  it("derives clean English and Vietnamese titles", () => {
    expect(deriveEnglishDraftTitle("winter-wonders-draft-c-16no")).toBe(
      "Winter Wonders Draft C",
    );
    expect(deriveEnglishDraftTitle("stellar-capricorn-draft-1kig")).toBe(
      "Stellar Capricorn Draft",
    );
    expect(deriveEnglishDraftTitle("toty-27-draft-a-9xyz")).toBe(
      "TOTY 27 Draft A",
    );
    expect(
      normalizeVietnameseDraftTitle(
        "Chiêu Mộ WINTER WONDERS C",
        "Winter Wonders Draft C",
      ),
    ).toBe("Chiêu Mộ Winter Wonders C");
    expect(
      normalizeVietnameseDraftTitle(
        "Chiêu Mộ Chòm Sao Ma Kết",
        "Stellar Capricorn Draft",
      ),
    ).toBe("Chiêu Mộ Chòm Sao Ma Kết");
  });

  it("parses live, upcoming, and ended drafts from turbo-stream loaderData", () => {
    const html = buildMockTurboStreamHtml({
      mode: "list",
      now: 1798122222250,
      cards: {
        "30925114": { id: "30925114", name: "Bergkamp", ovr: 123, program: "ww27" },
        "24056322": { id: "24056322", name: "Pulisic", ovr: 122, program: "ww27" },
        "24056326": { id: "24056326", name: "Dorgu", ovr: 121, program: "ww27" },
      },
      art: {
        "winter-wonders-draft-c-16no": {
          logo: "/media/poster/ww27-logo.eb1804b343.png",
        },
      },
      live: [
        {
          slug: "winter-wonders-draft-a-163p",
          title: "Chiêu Mộ Winter Wonders A",
          start: "2026-12-24T01:00:00Z",
          end: "2026-12-31T01:00:00Z",
          tradeable: 1,
          pools: [
            {
              pool: "A",
              chance: 1.5,
              pity: 70,
              groups: [
                { ovr: 123, chance: 0.15, named: true, cards: ["30925114"] },
                { ovr: 122, chance: 0.6, named: true, cards: ["24056322"] },
                { ovr: 121, chance: 0.75, named: true, cards: ["24056326"] },
              ],
            },
            {
              pool: "B",
              chance: 18,
              pity: 10,
              groups: [
                { ovr: 120, chance: 4, cards: ["24056301", "24056302"] },
                { ovr: 119, chance: 6, cards: ["24056303"] },
                { ovr: 118, chance: 8, cards: ["24056305"] },
              ],
            },
            {
              pool: "C",
              chance: 80.5,
              groups: [
                { ovr: 117, chance: 16.1, cards: [] },
                { ovr: 116, chance: 16.1, cards: [] },
                { ovr: 115, chance: 16.1, cards: [] },
                { ovr: 114, chance: 16.1, cards: [] },
                { ovr: 113, chance: 16.1, cards: [] },
              ],
            },
          ],
        },
      ],
      upcoming: [
        {
          slug: "winter-wonders-draft-c-16no",
          title: "Chiêu Mộ WINTER WONDERS C",
          start: "2026-12-31T01:00:00Z",
          end: "2027-01-07T01:00:00Z",
          tradeable: 1,
          pools: [
            {
              pool: "A",
              chance: 1.5,
              groups: [{ ovr: 123, chance: 1.5, cards: ["30925122"] }],
            },
            {
              pool: "B",
              chance: 18,
              groups: [{ ovr: 120, chance: 18, cards: ["24056310"] }],
            },
          ],
        },
      ],
      ended: [],
      earlier: [
        {
          slug: "ancient-draft-1234",
          title: "Old Draft Without Pools",
          start: "2025-02-01T01:00:00Z",
          end: "2025-02-08T01:00:00Z",
        },
      ],
    });

    const parsed = parseFcmhubDraftsHtml(html);
    expect(parsed.liveCount).toBe(1);
    expect(parsed.upcomingCount).toBe(1);
    expect(parsed.endedCount).toBe(0);
    expect(parsed.drafts).toHaveLength(2);

    const live = parsed.drafts[0]!;
    expect(live.slug).toBe("winter-wonders-a");
    expect(live.sourceSlug).toBe("winter-wonders-draft-a-163p");
    expect(live.programId).toBe("PROGRAM_WW27");
    expect(live.titleEn).toBe("Winter Wonders Draft A");
    expect(live.titleVi).toBe("Chiêu Mộ Winter Wonders A");
    expect(live.poolA).toEqual([
      { playerId: "30925114", displayOddsPct: 0.15, ovr: 123 },
      { playerId: "24056322", displayOddsPct: 0.6, ovr: 122 },
      { playerId: "24056326", displayOddsPct: 0.75, ovr: 121 },
    ]);
    expect(live.poolB).toEqual([
      { ovr: 120, tierOddsPct: 4, playerIds: ["24056301", "24056302"] },
      { ovr: 119, tierOddsPct: 6, playerIds: ["24056303"] },
      { ovr: 118, tierOddsPct: 8, playerIds: ["24056305"] },
    ]);
    expect(live.poolC).toHaveLength(5);

    const upcoming = parsed.drafts[1]!;
    expect(upcoming.slug).toBe("winter-wonders-c");
    expect(upcoming.programId).toBe("PROGRAM_WW27");
    expect(upcoming.titleVi).toBe("Chiêu Mộ Winter Wonders C");
  });
});
