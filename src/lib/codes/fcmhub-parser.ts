import * as cheerio from "cheerio";
import type { RedeemCodeStatus } from "@/db/postgres-schema";

export const FCMHUB_VN_CODES_URL = "https://vn.fcmhub.com/codes";
export const GARENA_VN_REDEEM_URL = "https://fcmobile.garena.vn/";

export type ParsedFcmhubCode = {
  code: string;
  sourceId?: string;
  reward: string;
  link?: string;
  status: RedeemCodeStatus;
  startsAt?: number;
  endsAt?: number;
  sourceUpdatedAt?: number;
};

export type ParsedFcmhubCodesPage = {
  codes: ParsedFcmhubCode[];
  sourceUpdatedAt?: number;
  parsedVia: "turbo-stream" | "html";
};

function parseIsoTimestamp(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.trunc(value);
  }
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeCodeText(raw: unknown): string | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }
  const compact = raw.replace(/\s+/g, "").trim().toUpperCase();
  if (compact.length < 2 || compact.length > 64) {
    return undefined;
  }
  return compact;
}

function normalizeHttpLink(raw: unknown): string | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeStatus(raw: unknown): RedeemCodeStatus {
  if (typeof raw === "string" && raw.trim().toLowerCase() === "expired") {
    return "expired";
  }
  return "active";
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
        if (Number.isInteger(keyIndex) && keyIndex >= 0 && keyIndex < pool.length) {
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

function extractCodesFromTurboStream(html: string): ParsedFcmhubCodesPage | null {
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
      if (!root || typeof root !== "object") continue;

      const loaderData = (root as Record<string, unknown>).loaderData;
      if (!loaderData || typeof loaderData !== "object") continue;

      for (const routeValue of Object.values(
        loaderData as Record<string, unknown>,
      )) {
        if (!routeValue || typeof routeValue !== "object") continue;
        const route = routeValue as Record<string, unknown>;
        if (route.page !== "codes" || !Array.isArray(route.content)) continue;

        const codes: ParsedFcmhubCode[] = [];
        let latestUpdatedAt: number | undefined;

        for (const item of route.content) {
          if (!item || typeof item !== "object") continue;
          const record = item as Record<string, unknown>;
          const code = normalizeCodeText(record.title ?? record.code);
          if (!code) continue;

          const updatedAt = parseIsoTimestamp(record.updatedAt);
          if (
            updatedAt !== undefined &&
            (latestUpdatedAt === undefined || updatedAt > latestUpdatedAt)
          ) {
            latestUpdatedAt = updatedAt;
          }

          codes.push({
            code,
            sourceId:
              typeof record.id === "string" && record.id.trim()
                ? record.id.trim()
                : undefined,
            reward:
              typeof record.body === "string" ? record.body.trim() : "",
            link: normalizeHttpLink(record.link),
            status: normalizeStatus(record.status),
            startsAt: parseIsoTimestamp(record.startsAt),
            endsAt: parseIsoTimestamp(record.endsAt),
            sourceUpdatedAt: updatedAt,
          });
        }

        return {
          codes: dedupeParsedCodes(codes),
          sourceUpdatedAt: latestUpdatedAt,
          parsedVia: "turbo-stream",
        };
      }
    }
  }

  return null;
}

function extractCodesFromHtml(html: string): ParsedFcmhubCodesPage | null {
  const $ = cheerio.load(html);
  const root = $(".codes-page");
  if (root.length === 0) {
    return null;
  }

  const pageUpdatedAt = parseIsoTimestamp(
    root.find("time[datetime]").first().attr("datetime"),
  );
  const codes: ParsedFcmhubCode[] = [];

  root.find(".code-grid .code-card, article.code-card").each((_, el) => {
    const card = $(el);
    const code = normalizeCodeText(card.find("code").first().text());
    if (!code) return;
    const reward = card.find("p").first().text().trim();
    const link = normalizeHttpLink(card.find("a[href]").first().attr("href"));
    const badgeText = card.find(".badge").first().text().trim().toLowerCase();
    const status: RedeemCodeStatus =
      badgeText.includes("expired") || badgeText.includes("hết hạn")
        ? "expired"
        : "active";
    codes.push({
      code,
      reward,
      link,
      status,
      sourceUpdatedAt: pageUpdatedAt,
    });
  });

  root.find("ul.code-expired li").each((_, el) => {
    const item = $(el);
    const code = normalizeCodeText(item.find("code").first().text());
    if (!code) return;
    const reward = item.find("span").first().text().trim();
    codes.push({
      code,
      reward,
      status: "expired",
      sourceUpdatedAt: pageUpdatedAt,
    });
  });

  return {
    codes: dedupeParsedCodes(codes),
    sourceUpdatedAt: pageUpdatedAt,
    parsedVia: "html",
  };
}

function dedupeParsedCodes(
  items: readonly ParsedFcmhubCode[],
): ParsedFcmhubCode[] {
  const byCode = new Map<string, ParsedFcmhubCode>();
  for (const item of items) {
    const prev = byCode.get(item.code);
    if (!prev) {
      byCode.set(item.code, item);
      continue;
    }
    // Prefer active over expired, and prefer richer metadata.
    const preferNext =
      (item.status === "active" && prev.status === "expired") ||
      (item.status === prev.status &&
        (item.sourceUpdatedAt ?? 0) >= (prev.sourceUpdatedAt ?? 0));
    byCode.set(item.code, preferNext ? { ...prev, ...item } : { ...item, ...prev });
  }
  return [...byCode.values()];
}

/**
 * Parse redeem codes from vn.fcmhub.com/codes HTML.
 * Decodes React Router's structured turbo-stream loaderData first (preserving
 * IDs, timestamps, links, and status) and falls back to DOM scraping.
 */
export function parseFcmhubCodesHtml(html: string): ParsedFcmhubCodesPage {
  const fromStream = extractCodesFromTurboStream(html);
  if (fromStream) {
    return fromStream;
  }
  const fromHtml = extractCodesFromHtml(html);
  if (fromHtml) {
    return fromHtml;
  }
  throw new Error("Could not find codes data in FCMHub /codes response.");
}
