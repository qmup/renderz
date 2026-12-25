import {
  FCMHUB_VN_ORIGIN,
  parseFcmhubPlayersHtml,
  parseFcmhubProgramSitemapXml,
  parseFcmhubProgramsHtml,
  type FcmhubPlayersPage,
  type FcmhubProgramTile,
} from "@/lib/providers/fcmhub/player-parser";

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_MIN_INTERVAL_MS = 450;
const MAX_ATTEMPTS = 3;

const FCMHUB_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
} as const;

export class FcmhubClient {
  private lastRequestAt = 0;

  constructor(
    private readonly options: {
      minIntervalMs?: number;
      timeoutMs?: number;
    } = {},
  ) {}

  private async throttle(): Promise<void> {
    const minInterval = this.options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < minInterval) {
      await new Promise((resolve) => setTimeout(resolve, minInterval - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  async getText(url: string): Promise<string> {
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      await this.throttle();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(url, {
          method: "GET",
          headers: FCMHUB_HEADERS,
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 429 || response.status >= 500) {
          throw new Error(`FCMHub HTTP ${response.status} for ${url}`);
        }
        if (!response.ok) {
          const err = new Error(`FCMHub HTTP ${response.status} for ${url}`);
          (err as { fatal?: boolean }).fatal = true;
          throw err;
        }
        return await response.text();
      } catch (error) {
        lastError = error;
        if ((error as { fatal?: boolean })?.fatal || attempt === MAX_ATTEMPTS) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1_500));
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(String(lastError));
  }

  async listLatestPlayersPage(
    page = 1,
    fetchedAt = Date.now(),
  ): Promise<FcmhubPlayersPage> {
    const url =
      page > 1
        ? `${FCMHUB_VN_ORIGIN}/players?sort=latest&tradeable=all&page=${page}`
        : `${FCMHUB_VN_ORIGIN}/players?sort=latest&tradeable=all`;
    const html = await this.getText(url);
    return parseFcmhubPlayersHtml(html, { fetchedAt });
  }

  async listPrograms(options: { maxPages?: number } = {}): Promise<FcmhubProgramTile[]> {
    const maxPages = options.maxPages ?? 6;
    const tiles: FcmhubProgramTile[] = [];
    const seen = new Set<string>();
    let total = 0;

    for (let page = 1; page <= maxPages; page += 1) {
      const url =
        page > 1
          ? `${FCMHUB_VN_ORIGIN}/programs?page=${page}`
          : `${FCMHUB_VN_ORIGIN}/programs`;
      const html = await this.getText(url);
      const parsed = parseFcmhubProgramsHtml(html);
      total = Math.max(total, parsed.total);
      for (const tile of parsed.tiles) {
        if (seen.has(tile.slug)) continue;
        seen.add(tile.slug);
        tiles.push(tile);
      }
      if (parsed.tiles.length === 0 || tiles.length >= total) {
        break;
      }
    }

    return tiles;
  }

  async listProgramSlugsFromSitemap(): Promise<string[]> {
    const xml = await this.getText(`${FCMHUB_VN_ORIGIN}/sitemaps/programs.xml`);
    return parseFcmhubProgramSitemapXml(xml);
  }

  async listProgramCardsPage(
    programSlug: string,
    page = 1,
    fetchedAt = Date.now(),
  ): Promise<FcmhubPlayersPage> {
    const safeSlug = encodeURIComponent(programSlug.trim());
    const url =
      page > 1
        ? `${FCMHUB_VN_ORIGIN}/programs/${safeSlug}?tradeable=all&page=${page}`
        : `${FCMHUB_VN_ORIGIN}/programs/${safeSlug}?tradeable=all`;
    const html = await this.getText(url);
    return parseFcmhubPlayersHtml(html, { fetchedAt });
  }
}
