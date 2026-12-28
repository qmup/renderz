import { describe, expect, it } from "vitest";
import {
  isSamePlayerIdentity,
  resolveFcmhubInsertedAddedAt,
} from "@/lib/providers/fcmhub/sync-players";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("isSamePlayerIdentity", () => {
  it("detects genuine Global-vs-VN ID collisions as different players", () => {
    expect(
      isSamePlayerIdentity(
        { name: "Erling Haaland", slug: "haaland" },
        { name: "Kylian Mbappé", slug: "mbappe" },
      ),
    ).toBe(false);
    expect(
      isSamePlayerIdentity(
        { name: "Erling Haaland", slug: "haaland" },
        { name: "Lionel Messi", slug: "messi" },
      ),
    ).toBe(false);
    expect(
      isSamePlayerIdentity(
        { name: "Zinedine Zidane", slug: "zidane" },
        { name: "Wayne Rooney", slug: "rooney" },
      ),
    ).toBe(false);
    expect(
      isSamePlayerIdentity(
        { name: "Robert Pirès", slug: "pires" },
        { name: "Eden Hazard", slug: "hazard" },
      ),
    ).toBe(false);
    expect(
      isSamePlayerIdentity(
        { name: "George Best", slug: "best" },
        { name: "Robin van Persie", slug: "van-persie" },
      ),
    ).toBe(false);
  });

  it("matches the same footballer across diacritics, full names, and RenderZ ASCII slugs", () => {
    expect(
      isSamePlayerIdentity(
        { name: "Ricardo Izecson dos Santos Leite", slug: "kaká" },
        { name: "Ricardo Izecson dos Santos Leite", slug: "kaka" },
      ),
    ).toBe(true);
    expect(
      isSamePlayerIdentity(
        { name: "Franck Ribéry", slug: "rib-ry" },
        { name: "Franck Ribéry", slug: "ribery" },
      ),
    ).toBe(true);
    expect(
      isSamePlayerIdentity(
        { name: "Giuliano Simeone", slug: "simeone" },
        { name: "Giuliano Simeone", slug: "giuliano" },
      ),
    ).toBe(true);
    expect(
      isSamePlayerIdentity(
        { name: "Edson Arantes Nascimento", slug: "pel" },
        { name: "Edson Arantes Nascimento", slug: "pele" },
      ),
    ).toBe(true);
  });
});

describe("resolveFcmhubInsertedAddedAt", () => {
  const now = Date.UTC(2026, 11, 25, 1, 0, 0);

  it("inherits the event timestamp when backfilling a card from an ended event (> 14 days old)", () => {
    const championsAddedAt = Date.UTC(2026, 7, 5, 9, 21, 30);
    expect(
      resolveFcmhubInsertedAddedAt({
        fetchedAt: now,
        programLatestAddedAt: championsAddedAt,
        cardNumericId: 30916819,
        maxIdInPrefix: 30925144,
      }),
    ).toBe(championsAddedAt);
  });

  it("uses nearest lower-ID neighbor when backfilling an unseen historical event", () => {
    const neighborAddedAt = Date.UTC(2026, 6, 29, 13, 47, 20);
    expect(
      resolveFcmhubInsertedAddedAt({
        fetchedAt: now,
        programLatestAddedAt: undefined,
        nearestLowerIdAddedAt: neighborAddedAt,
        cardNumericId: 30917007,
        maxIdInPrefix: 30925144,
      }),
    ).toBe(neighborAddedAt);
  });

  it("keeps fetchedAt for a brand-new event at the top of the ID range", () => {
    expect(
      resolveFcmhubInsertedAddedAt({
        fetchedAt: now,
        programLatestAddedAt: undefined,
        nearestLowerIdAddedAt: Date.UTC(2026, 11, 16, 14, 55, 18),
        cardNumericId: 30925300,
        maxIdInPrefix: 30925144,
      }),
    ).toBe(now);
  });

  it("keeps fetchedAt for a new drop inside an active event (<= 14 days old)", () => {
    expect(
      resolveFcmhubInsertedAddedAt({
        fetchedAt: now,
        programLatestAddedAt: now - 7 * DAY_MS,
        cardNumericId: 30925210,
        maxIdInPrefix: 30925144,
      }),
    ).toBe(now);
  });
});
