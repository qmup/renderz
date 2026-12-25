import { describe, expect, it } from "vitest";
import {
  escapeLike,
  facetValuesFromCounts,
  normalizePlayerListQuery,
  playerSearchNeedle,
} from "@/lib/catalog/query-engine";
import { playerListQueryFromSearchParams } from "@/lib/domain/query";

describe("normalizePlayerListQuery", () => {
  it("applies defaults", () => {
    const query = normalizePlayerListQuery({});
    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(24);
    expect(query.sort).toBe("rating_desc");
    expect(query.q).toBe("");
  });

  it("clamps page and pageSize", () => {
    expect(normalizePlayerListQuery({ page: 0 }).page).toBe(1);
    expect(normalizePlayerListQuery({ pageSize: 999 }).pageSize).toBe(100);
    expect(normalizePlayerListQuery({ pageSize: 0 }).pageSize).toBe(1);
  });
});

describe("search helpers", () => {
  it("folds diacritics and strips LIKE wildcards from search needles", () => {
    expect(playerSearchNeedle("  Kylian Mbappé  ")).toBe("kylian mbappe");
    expect(playerSearchNeedle("Cesc_100%")).toBe("cesc 100 ");
  });

  it("escapes LIKE metacharacters", () => {
    expect(escapeLike("100%_\\test")).toBe("100\\%\\_\\\\test");
  });
});

describe("facetValuesFromCounts", () => {
  it("aggregates counts, sorts descending then alphabetically, and keeps selected zeroes", () => {
    expect(
      facetValuesFromCounts(
        [
          ["ST", 2],
          ["LW", 2],
          ["ST", 1],
          ["", 5],
        ],
        ["GK"],
      ),
    ).toEqual([
      { value: "ST", count: 3 },
      { value: "LW", count: 2 },
      { value: "GK", count: 0 },
    ]);
  });
});

describe("playerListQueryFromSearchParams", () => {
  it("parses URLSearchParams", () => {
    const query = playerListQueryFromSearchParams(
      new URLSearchParams("q=messi&position=ST,RW&page=2&sort=name_asc"),
    );
    expect(query.q).toBe("messi");
    expect(query.filters.positions).toEqual(["ST", "RW"]);
    expect(query.page).toBe(2);
    expect(query.sort).toBe("name_asc");
  });
});
