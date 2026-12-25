import {
  RENDERZ_PROGRAM_CATALOG,
  normalizeProgramKey,
} from "@/lib/catalog/programs";
import type {
  DraftConfig,
  DraftPoolAEntry,
  DraftPoolBTier,
  DraftPoolCBucket,
} from "@/lib/draft/engine";

export const FCMHUB_VN_DRAFTS_URL = "https://vn.fcmhub.com/drafts";

const DEFAULT_POOL_C_BUCKETS: readonly DraftPoolCBucket[] = [
  { ovr: 117, displayOddsPct: 16.1 },
  { ovr: 116, displayOddsPct: 16.1 },
  { ovr: 115, displayOddsPct: 16.1 },
  { ovr: 114, displayOddsPct: 16.1 },
  { ovr: 113, displayOddsPct: 16.1 },
];

const CROSS_EVENT_KEYS = new Set([
  "ICONS",
  "HEROS8",
  "HEROES8",
  "HEROES",
  "HEROS",
  "HOFS",
]);

const UPPERCASE_TOKENS = new Set([
  "TOTY",
  "UTOTY",
  "TOTS",
  "UTOTS",
  "TOTW",
  "POTM",
  "UCL",
  "UEL",
  "UECL",
  "UEFA",
  "CONMEBOL",
  "MLS",
  "LNY",
  "EPL",
  "EOE",
  "AFC",
  "FC",
]);

export type UpstreamDraftSection = "live" | "upcoming" | "ended";

export type ParsedFcmhubDraft = DraftConfig & {
  sourceSlug: string;
  section: UpstreamDraftSection;
};

export type ParsedFcmhubDraftsPage = {
  drafts: ParsedFcmhubDraft[];
  liveCount: number;
  upcomingCount: number;
  endedCount: number;
  upstreamNowMs?: number;
};

const canonicalProgramByKey = new Map<string, string>();
for (const entry of RENDERZ_PROGRAM_CATALOG) {
  const canonical = entry.aliases[0];
  if (!canonical) continue;
  const programId = canonical.startsWith("PROGRAM_")
    ? canonical
    : `PROGRAM_${canonical}`;
  for (const alias of entry.aliases) {
    const key = normalizeProgramKey(alias);
    if (key && !canonicalProgramByKey.has(key)) {
      canonicalProgramByKey.set(key, programId);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function roundPct(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function parseIsoUtc(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Strip FCMHub's 4-char trailing id and redundant `-draft` segment so URLs and
 * localStorage keys stay clean and backwards-compatible (`rivals-draft-h-shmc` -> `rivals-h`,
 * `winter-wonders-draft-a-163p` -> `winter-wonders-a`).
 */
export function normalizeDraftSlug(sourceSlug: string): string {
  const lower = sourceSlug.trim().toLowerCase();
  const withoutHash = lower.replace(/-[a-z0-9]{4}$/, "");
  const withoutDraft = withoutHash
    .replace(/-draft(?=-|$)/g, "")
    .replace(/^draft-/, "")
    .replace(/^-+|-+$/g, "");
  return withoutDraft || withoutHash || lower;
}

export function deriveEnglishDraftTitle(sourceSlug: string): string {
  const lower = sourceSlug.trim().toLowerCase();
  const withoutHash = lower.replace(/-[a-z0-9]{4}$/, "");
  const parts = withoutHash.split("-").filter(Boolean);
  if (parts.length === 0) {
    return sourceSlug.trim();
  }
  return parts
    .map((word) => {
      const upper = word.toUpperCase();
      if (word.length === 1 || UPPERCASE_TOKENS.has(upper)) {
        return upper;
      }
      if (/^\d+$/.test(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

/**
 * Normalize occasional SHOUTING CASE words in upstream Vietnamese titles
 * (e.g. "Chiêu Mộ WINTER WONDERS C" -> "Chiêu Mộ Winter Wonders C") while
 * preserving Vietnamese diacritics, single-letter tiers, and acronyms.
 */
export function normalizeVietnameseDraftTitle(
  rawTitle: string | undefined,
  fallbackEn: string,
): string {
  const trimmed = rawTitle?.replace(/\s+/g, " ").trim();
  if (!trimmed) {
    return fallbackEn;
  }
  return trimmed
    .split(" ")
    .map((token) => {
      if (/^[A-Z]{5,}$/.test(token) && !UPPERCASE_TOKENS.has(token)) {
        return token.charAt(0) + token.slice(1).toLowerCase();
      }
      return token;
    })
    .join(" ");
}

function toCanonicalProgramId(rawToken: string | undefined): string | undefined {
  if (!rawToken) return undefined;
  const cleaned = rawToken
    .trim()
    .replace(/^PROGRAM_/i, "")
    .replace(/[^A-Za-z0-9_]/g, "")
    .toUpperCase();
  if (!cleaned) return undefined;
  const byCatalog = canonicalProgramByKey.get(normalizeProgramKey(cleaned));
  return byCatalog ?? `PROGRAM_${cleaned}`;
}

function programTokenFromArtPath(pathValue: unknown): string | undefined {
  if (typeof pathValue !== "string") return undefined;
  const filename = pathValue.split("/").pop() ?? "";
  const match = filename.match(/^([a-z0-9_]+)-(?:logo|background|walkout)\b/i);
  return match?.[1];
}

function matchProgramFromText(text: string): string | undefined {
  const normalized = text.toLowerCase().replace(/[-_]+/g, " ");
  let bestProgramId: string | undefined;
  let bestLength = 0;

  for (const entry of RENDERZ_PROGRAM_CATALOG) {
    const canonical = entry.aliases[0];
    if (!canonical) continue;
    const key = normalizeProgramKey(canonical);
    if (CROSS_EVENT_KEYS.has(key)) continue;

    const candidates = [entry.label, ...(entry.names ?? [])];
    for (const candidate of candidates) {
      const needle = candidate
        .toLowerCase()
        .replace(/\b20?\d{2}\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (needle.length < 4) continue;
      if (normalized.includes(needle) && needle.length > bestLength) {
        bestLength = needle.length;
        bestProgramId = canonical.startsWith("PROGRAM_")
          ? canonical
          : `PROGRAM_${canonical}`;
      }
    }
  }

  return bestProgramId;
}

function resolveDraftProgramId(
  sourceSlug: string,
  titleVi: string,
  cardIds: readonly string[],
  cardsMap: Record<string, unknown> | undefined,
  artMap: Record<string, unknown> | undefined,
): string {
  const eventCounts = new Map<string, number>();
  const crossCounts = new Map<string, number>();

  if (cardsMap) {
    for (const id of cardIds) {
      const card = cardsMap[id];
      if (!isRecord(card) || typeof card.program !== "string") continue;
      const programId = toCanonicalProgramId(card.program);
      if (!programId) continue;
      const key = normalizeProgramKey(programId);
      if (CROSS_EVENT_KEYS.has(key)) {
        crossCounts.set(programId, (crossCounts.get(programId) ?? 0) + 1);
      } else {
        eventCounts.set(programId, (eventCounts.get(programId) ?? 0) + 1);
      }
    }
  }

  if (eventCounts.size > 0) {
    return [...eventCounts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  }

  const artEntry = artMap?.[sourceSlug];
  if (isRecord(artEntry)) {
    const token =
      programTokenFromArtPath(artEntry.logo) ??
      programTokenFromArtPath(artEntry.scene) ??
      programTokenFromArtPath(artEntry.walkout);
    const fromArt = toCanonicalProgramId(token);
    if (fromArt) {
      return fromArt;
    }
  }

  const fromSlugOrTitle =
    matchProgramFromText(sourceSlug) ?? matchProgramFromText(titleVi);
  if (fromSlugOrTitle) {
    return fromSlugOrTitle;
  }

  if (crossCounts.size > 0) {
    return [...crossCounts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  }

  return "PROGRAM_ICONS";
}

function decodeTurboStreamValue(
  pool: readonly unknown[],
  index: number,
  visiting: Set<number>,
): unknown {
  if (index === -5) return undefined;
  if (index === -7) return null;
  if (index < 0 || index >= pool.length) return undefined;
  if (visiting.has(index)) return undefined;

  const raw = pool[index];
  if (raw === null || typeof raw !== "object") {
    return raw;
  }

  visiting.add(index);
  try {
    if (Array.isArray(raw)) {
      if (raw.length === 2 && raw[0] === "D" && typeof raw[1] === "number") {
        return new Date(raw[1]).toISOString();
      }
      return raw.map((item) =>
        typeof item === "number"
          ? decodeTurboStreamValue(pool, item, visiting)
          : item,
      );
    }

    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      let resolvedKey = key;
      if (key.startsWith("_")) {
        const keyIndex = Number(key.slice(1));
        if (
          Number.isInteger(keyIndex) &&
          keyIndex >= 0 &&
          keyIndex < pool.length
        ) {
          resolvedKey = String(pool[keyIndex]);
        }
      }
      result[resolvedKey] =
        typeof value === "number"
          ? decodeTurboStreamValue(pool, value, visiting)
          : value;
    }
    return result;
  } finally {
    visiting.delete(index);
  }
}

function parseCardIds(rawCards: unknown): string[] {
  if (!Array.isArray(rawCards)) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of rawCards) {
    const id =
      typeof item === "string" || typeof item === "number"
        ? String(item).trim()
        : "";
    if (!/^\d+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function parseDraftPools(rawPools: unknown): {
  poolA: DraftPoolAEntry[];
  poolB: DraftPoolBTier[];
  poolC: DraftPoolCBucket[];
} | null {
  if (!Array.isArray(rawPools)) return null;

  const poolA: DraftPoolAEntry[] = [];
  const seenPoolA = new Set<string>();
  const poolBByOvr = new Map<
    number,
    { tierOddsPct: number; playerIds: string[]; seen: Set<string> }
  >();
  const poolCByOvr = new Map<number, number>();

  for (const poolObj of rawPools) {
    if (!isRecord(poolObj) || typeof poolObj.pool !== "string") continue;
    const poolName = poolObj.pool.trim().toUpperCase();
    const groups = Array.isArray(poolObj.groups) ? poolObj.groups : [];

    if (poolName === "A") {
      for (const group of groups) {
        if (!isRecord(group)) continue;
        const chance =
          typeof group.chance === "number" && Number.isFinite(group.chance)
            ? group.chance
            : 0;
        const ovr =
          typeof group.ovr === "number" && Number.isInteger(group.ovr)
            ? group.ovr
            : undefined;
        const cards = parseCardIds(group.cards);
        if (cards.length === 0 || chance <= 0) continue;
        const perCardChance = roundPct(chance / cards.length);
        for (const playerId of cards) {
          if (seenPoolA.has(playerId)) continue;
          seenPoolA.add(playerId);
          poolA.push({
            playerId,
            displayOddsPct: perCardChance,
            ...(ovr !== undefined ? { ovr } : {}),
          });
        }
      }
    } else if (poolName === "B") {
      for (const group of groups) {
        if (!isRecord(group)) continue;
        const ovr =
          typeof group.ovr === "number" && Number.isInteger(group.ovr)
            ? group.ovr
            : undefined;
        const chance =
          typeof group.chance === "number" && Number.isFinite(group.chance)
            ? group.chance
            : 0;
        const cards = parseCardIds(group.cards);
        if (ovr === undefined || cards.length === 0 || chance <= 0) continue;

        const existing = poolBByOvr.get(ovr) ?? {
          tierOddsPct: 0,
          playerIds: [],
          seen: new Set<string>(),
        };
        existing.tierOddsPct = roundPct(existing.tierOddsPct + chance);
        for (const id of cards) {
          if (!existing.seen.has(id)) {
            existing.seen.add(id);
            existing.playerIds.push(id);
          }
        }
        poolBByOvr.set(ovr, existing);
      }
    } else if (poolName === "C") {
      for (const group of groups) {
        if (!isRecord(group)) continue;
        const ovr =
          typeof group.ovr === "number" && Number.isInteger(group.ovr)
            ? group.ovr
            : undefined;
        const chance =
          typeof group.chance === "number" && Number.isFinite(group.chance)
            ? group.chance
            : 0;
        if (ovr === undefined || chance <= 0) continue;
        poolCByOvr.set(ovr, roundPct((poolCByOvr.get(ovr) ?? 0) + chance));
      }
    }
  }

  if (poolA.length === 0 || poolBByOvr.size === 0) {
    return null;
  }

  const poolB: DraftPoolBTier[] = [...poolBByOvr.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([ovr, entry]) => ({
      ovr,
      tierOddsPct: entry.tierOddsPct,
      playerIds: entry.playerIds,
    }));

  const poolC: DraftPoolCBucket[] =
    poolCByOvr.size > 0
      ? [...poolCByOvr.entries()]
          .sort((a, b) => b[0] - a[0])
          .map(([ovr, displayOddsPct]) => ({ ovr, displayOddsPct }))
      : [...DEFAULT_POOL_C_BUCKETS];

  return { poolA, poolB, poolC };
}

function disambiguateSlug(
  baseSlug: string,
  sourceSlug: string,
  usedSlugs: Set<string>,
): string {
  if (!usedSlugs.has(baseSlug)) {
    usedSlugs.add(baseSlug);
    return baseSlug;
  }
  const hashMatch = sourceSlug.trim().toLowerCase().match(/-([a-z0-9]{4})$/);
  const withHash = hashMatch?.[1] ? `${baseSlug}-${hashMatch[1]}` : sourceSlug.trim().toLowerCase();
  if (!usedSlugs.has(withHash)) {
    usedSlugs.add(withHash);
    return withHash;
  }
  const rawLower = sourceSlug.trim().toLowerCase();
  usedSlugs.add(rawLower);
  return rawLower;
}

/**
 * Parse FC Mobile VN drafts (live, upcoming, and recent ended pools) from
 * vn.fcmhub.com/drafts React Router turbo-stream loaderData.
 */
export function parseFcmhubDraftsHtml(html: string): ParsedFcmhubDraftsPage {
  const enqueuePattern =
    /streamController\.enqueue\(("(?:\\.|[^"\\])*")\)/g;
  let match: RegExpExecArray | null;

  while ((match = enqueuePattern.exec(html)) !== null) {
    const encodedLiteral = match[1];
    if (!encodedLiteral) continue;

    let streamText: unknown;
    try {
      streamText = JSON.parse(encodedLiteral);
    } catch {
      continue;
    }
    if (typeof streamText !== "string") continue;

    for (const line of streamText.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("[")) continue;

      let pool: unknown;
      try {
        pool = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (!Array.isArray(pool) || pool.length === 0) continue;

      const root = decodeTurboStreamValue(pool, 0, new Set());
      if (!isRecord(root) || !isRecord(root.loaderData)) continue;

      for (const routeValue of Object.values(root.loaderData)) {
        if (!isRecord(routeValue)) continue;
        if (
          !Array.isArray(routeValue.live) &&
          !Array.isArray(routeValue.upcoming)
        ) {
          continue;
        }

        const cardsMap = isRecord(routeValue.cards)
          ? routeValue.cards
          : undefined;
        const artMap = isRecord(routeValue.art) ? routeValue.art : undefined;
        const upstreamNowMs =
          typeof routeValue.now === "number" && Number.isFinite(routeValue.now)
            ? Math.trunc(routeValue.now)
            : undefined;

        const drafts: ParsedFcmhubDraft[] = [];
        const seenSourceSlugs = new Set<string>();
        const usedSlugs = new Set<string>();
        const sectionCounts: Record<UpstreamDraftSection, number> = {
          live: 0,
          upcoming: 0,
          ended: 0,
        };

        const sections: readonly UpstreamDraftSection[] = [
          "live",
          "upcoming",
          "ended",
        ];

        for (const section of sections) {
          const items = Array.isArray(routeValue[section])
            ? routeValue[section]
            : [];
          for (const rawItem of items) {
            if (!isRecord(rawItem)) continue;
            const sourceSlug =
              typeof rawItem.slug === "string" ? rawItem.slug.trim() : "";
            if (!sourceSlug || seenSourceSlugs.has(sourceSlug)) continue;

            const startsAt = parseIsoUtc(rawItem.start);
            const endsAt = parseIsoUtc(rawItem.end);
            if (!startsAt || !endsAt) continue;

            const parsedPools = parseDraftPools(rawItem.pools);
            if (!parsedPools) continue;

            seenSourceSlugs.add(sourceSlug);
            const baseSlug = normalizeDraftSlug(sourceSlug);
            const slug = disambiguateSlug(baseSlug, sourceSlug, usedSlugs);

            const titleEn = deriveEnglishDraftTitle(sourceSlug);
            const titleVi = normalizeVietnameseDraftTitle(
              typeof rawItem.title === "string" ? rawItem.title : undefined,
              titleEn,
            );
            const tradeablePct =
              typeof rawItem.tradeable === "number" &&
              Number.isFinite(rawItem.tradeable) &&
              rawItem.tradeable >= 0
                ? rawItem.tradeable
                : 1;

            const allCardIds = [
              ...parsedPools.poolA.map((e) => e.playerId),
              ...parsedPools.poolB.flatMap((t) => t.playerIds),
            ];
            const programId = resolveDraftProgramId(
              sourceSlug,
              titleVi,
              allCardIds,
              cardsMap,
              artMap,
            );

            drafts.push({
              slug,
              sourceSlug,
              section,
              programId,
              titleEn,
              titleVi,
              startsAt,
              endsAt,
              tradeablePct,
              poolA: parsedPools.poolA,
              poolB: parsedPools.poolB,
              poolC: parsedPools.poolC,
            });
            sectionCounts[section] += 1;
          }
        }

        return {
          drafts,
          liveCount: sectionCounts.live,
          upcomingCount: sectionCounts.upcoming,
          endedCount: sectionCounts.ended,
          upstreamNowMs,
        };
      }
    }
  }

  throw new Error("Could not find drafts data in FCMHub /drafts response.");
}
