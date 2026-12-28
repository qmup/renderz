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
    ).toBe("Mở Thẻ Winter Wonders C");
    expect(
      normalizeVietnameseDraftTitle(
        "Chiêu Mộ Chòm Sao Ma Kết",
        "Stellar Capricorn Draft",
      ),
    ).toBe("Mở Thẻ Chòm Sao Ma Kết");
  });

  it("parses Pool A rosters from live, upcoming, and ended drafts while ignoring Pool B/C", () => {
    const html = buildMockTurboStreamHtml({
      mode: "list",
      now: 1798122222250,
      cards: {
        "30925114": { id: "30925114", name: "Bergkamp", ovr: 123, program: "icons" },
        "24056301": { id: "24056301", name: "Pulisic", ovr: 120, program: "ww27" },
      },
      art: {
        "winter-wonders-draft-c-16no": {
          logo: "/media/poster/ww27-logo.eb1804b343.png",
          scene: "/media/poster/ww27-background.6185ae6f71.jpg",
          night: "#040607",
        },
      },
      live: [
        {
          slug: "winter-wonders-draft-a-163p",
          title: "Chiêu Mộ Winter Wonders A",
          start: "2026-12-24T01:00:00Z",
          end: "2026-12-31T01:00:00Z",
          pools: [
            {
              pool: "A",
              groups: [
                { ovr: 123, chance: 0.15, named: true, cards: ["30925114"] },
                { ovr: 122, chance: 0.6, named: true, cards: ["24056322"] },
                { ovr: 121, chance: 0.75, named: true, cards: ["24056326"] },
              ],
            },
            {
              pool: "B",
              groups: [{ ovr: 120, chance: 4, cards: ["24056301"] }],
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
          pools: [
            {
              pool: "A",
              groups: [{ ovr: 123, chance: 1.5, cards: ["30925122"] }],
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
    expect(live.titleVi).toBe("Mở Thẻ Winter Wonders A");
    expect(live.backgroundUrl).toBe(
      "https://vn.fcmhub.com/media/poster/ww27-background.6185ae6f71.jpg",
    );
    expect(live.themeColor).toBe("#040607");
    expect(live.poolA).toEqual([
      { playerId: "30925114", ovr: 123 },
      { playerId: "24056322", ovr: 122 },
      { playerId: "24056326", ovr: 121 },
    ]);

    const upcoming = parsed.drafts[1]!;
    expect(upcoming.slug).toBe("winter-wonders-c");
    expect(upcoming.programId).toBe("PROGRAM_WW27");
    expect(upcoming.titleVi).toBe("Mở Thẻ Winter Wonders C");
    expect(upcoming.backgroundUrl).toBe(
      "https://vn.fcmhub.com/media/poster/ww27-background.6185ae6f71.jpg",
    );
    expect(upcoming.themeColor).toBe("#040607");
  });
});
