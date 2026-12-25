import {
  PLAYER_LIST_DEFAULT_PAGE_SIZE,
  PLAYER_LIST_MAX_PAGE_SIZE,
  playerListQuerySchema,
  type FacetValue,
  type PlayerListQuery,
} from "@/lib/domain/query";

export type PlayerListFacetFilterKey =
  | "positions"
  | "programIds"
  | "nations"
  | "clubs"
  | "leagues";

type QueryInput = {
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: PlayerListQuery["sort"];
  filters?: {
    positions?: string[];
    programIds?: string[];
    nations?: string[];
    clubs?: string[];
    leagues?: string[];
    ratingMin?: number;
    ratingMax?: number;
    auctionable?: boolean;
    includeAltPositions?: boolean;
  };
};

export function normalizePlayerListQuery(input: QueryInput): PlayerListQuery {
  const page = Number.isFinite(input.page) ? Math.max(1, Math.trunc(input.page ?? 1)) : 1;
  const rawSize = Number.isFinite(input.pageSize)
    ? Math.trunc(input.pageSize ?? PLAYER_LIST_DEFAULT_PAGE_SIZE)
    : PLAYER_LIST_DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(
    PLAYER_LIST_MAX_PAGE_SIZE,
    Math.max(1, rawSize),
  );

  return playerListQuerySchema.parse({
    q: input.q ?? "",
    page,
    pageSize,
    sort: input.sort,
    filters: input.filters,
  });
}

export function escapeLike(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function foldSearchText(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Needle stored in `players.search_text` and matched with a substring LIKE. */
export function playerSearchNeedle(value: string): string {
  return foldSearchText(value.trim().replaceAll(/[%_\\]/g, " "));
}

/** Sort facet counts and keep a selected value visible even when its count is 0. */
export function facetValuesFromCounts(
  counts: Iterable<readonly [string, number]>,
  selected: readonly string[] = [],
): FacetValue[] {
  const map = new Map<string, number>();
  for (const [value, count] of counts) {
    if (!value) {
      continue;
    }
    map.set(value, (map.get(value) ?? 0) + count);
  }
  for (const value of selected) {
    if (value && !map.has(value)) {
      map.set(value, 0);
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([value, count]) => ({ value, count }));
}
