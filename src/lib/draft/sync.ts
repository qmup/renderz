import { eq, inArray } from "drizzle-orm";
import { isPostgresConfigured } from "@/db/database-config";
import { ensureDraftPoolsTables } from "@/db/draft-pools-table";
import { getPostgresDb } from "@/db/postgres";
import {
  draftPools,
  draftPoolsSyncMeta,
  players,
} from "@/db/postgres-schema";
import { normalizeProgramKey } from "@/lib/catalog/programs";
import {
  FCMHUB_VN_DRAFTS_URL,
  parseFcmhubDraftsHtml,
  type ParsedFcmhubDraft,
} from "@/lib/draft/fcmhub-parser";
import type { DraftConfig, DraftPoolAEntry } from "@/lib/draft/types";

const SYNC_META_ID = "fcmhub_vn";
export const DRAFTS_SYNC_TTL_MS = 10 * 60 * 1000;
export const DRAFTS_MANUAL_COOLDOWN_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;

const CROSS_EVENT_KEYS = new Set([
  "ICONS",
  "HEROS8",
  "HEROES8",
  "HEROES",
  "HEROS",
  "HOFS",
]);

export type SyncDraftsResult = {
  synced: boolean;
  skippedReason?: "fresh" | "cooldown" | "no_db";
  totalUpstream: number;
  liveCount: number;
  upcomingCount: number;
  endedCount: number;
  added: number;
  updated: number;
  removedUpcoming: number;
  /** Unique Pool A player IDs across live and upcoming drafts. */
  activeAndUpcomingPlayerIds: string[];
  error?: string;
};

let inflightSync: Promise<SyncDraftsResult> | undefined;

function sanitizePoolA(entries: readonly DraftPoolAEntry[]): DraftPoolAEntry[] {
  return entries.map((entry) =>
    entry.ovr !== undefined
      ? { playerId: entry.playerId, ovr: entry.ovr }
      : { playerId: entry.playerId },
  );
}

function rowToDraftConfig(row: typeof draftPools.$inferSelect): DraftConfig {
  return {
    slug: row.slug,
    sourceSlug: row.sourceSlug,
    programId: row.programId,
    titleEn: row.titleEn,
    titleVi: row.titleVi.replace(/chiêu\s+mộ/giu, "Mở Thẻ"),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    ...(row.backgroundUrl ? { backgroundUrl: row.backgroundUrl } : {}),
    ...(row.themeColor ? { themeColor: row.themeColor } : {}),
    poolA: sanitizePoolA(row.poolA),
  };
}

async function fetchFcmhubDraftsHtml(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(FCMHUB_VN_DRAFTS_URL, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`FCMHub /drafts returned HTTP ${response.status}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

async function readSyncMeta() {
  const db = getPostgresDb();
  const rows = await db
    .select()
    .from(draftPoolsSyncMeta)
    .where(eq(draftPoolsSyncMeta.id, SYNC_META_ID))
    .limit(1);
  return rows[0] ?? null;
}

function collectPoolAPlayerIds(draft: Pick<DraftConfig, "poolA">): string[] {
  const ids = new Set<string>();
  for (const entry of draft.poolA) {
    ids.add(entry.playerId);
  }
  return [...ids];
}

/**
 * Refine cross-event fallback `programId` values (such as `PROGRAM_ICONS`) using
 * `event_program_id` / `program_id` of stored Pool A players in Postgres.
 */
async function refineProgramIdsFromStoredPlayers(
  db: ReturnType<typeof getPostgresDb>,
  drafts: ParsedFcmhubDraft[],
): Promise<void> {
  const candidates = drafts.filter((d) =>
    CROSS_EVENT_KEYS.has(normalizeProgramKey(d.programId)),
  );
  if (candidates.length === 0) {
    return;
  }

  const neededIds = new Set<string>();
  for (const draft of candidates) {
    for (const id of collectPoolAPlayerIds(draft)) {
      neededIds.add(id);
    }
  }
  if (neededIds.size === 0) {
    return;
  }

  const rows = await db
    .select({
      id: players.id,
      programId: players.programId,
      eventProgramId: players.eventProgramId,
    })
    .from(players)
    .where(inArray(players.id, [...neededIds]));

  const progByPlayerId = new Map<string, string>();
  for (const row of rows) {
    const resolved = row.eventProgramId ?? row.programId;
    if (resolved && !CROSS_EVENT_KEYS.has(normalizeProgramKey(resolved))) {
      progByPlayerId.set(row.id, resolved);
    }
  }

  for (const draft of candidates) {
    const counts = new Map<string, number>();
    for (const id of collectPoolAPlayerIds(draft)) {
      const prog = progByPlayerId.get(id);
      if (prog) {
        counts.set(prog, (counts.get(prog) ?? 0) + 1);
      }
    }
    if (counts.size > 0) {
      draft.programId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    }
  }
}

async function upsertDraftRow(
  db: ReturnType<typeof getPostgresDb>,
  item: ParsedFcmhubDraft,
  firstSeenAt: number,
  now: number,
  prev?: typeof draftPools.$inferSelect,
): Promise<void> {
  const poolA = sanitizePoolA(item.poolA);
  const backgroundUrl = item.backgroundUrl ?? prev?.backgroundUrl ?? null;
  const themeColor = item.themeColor ?? prev?.themeColor ?? null;
  await db
    .insert(draftPools)
    .values({
      slug: item.slug,
      sourceSlug: item.sourceSlug,
      programId: item.programId,
      titleEn: item.titleEn,
      titleVi: item.titleVi,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      backgroundUrl,
      themeColor,
      poolA,
      firstSeenAt,
      syncedAt: now,
    })
    .onConflictDoUpdate({
      target: draftPools.slug,
      set: {
        sourceSlug: item.sourceSlug,
        programId: item.programId,
        titleEn: item.titleEn,
        titleVi: item.titleVi,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        backgroundUrl,
        themeColor,
        poolA,
        syncedAt: now,
      },
    });
}

async function runSyncOnce(options: {
  force?: boolean;
  ignoreCooldown?: boolean;
}): Promise<SyncDraftsResult> {
  if (!isPostgresConfigured()) {
    return {
      synced: false,
      skippedReason: "no_db",
      totalUpstream: 0,
      liveCount: 0,
      upcomingCount: 0,
      endedCount: 0,
      added: 0,
      updated: 0,
      removedUpcoming: 0,
      activeAndUpcomingPlayerIds: [],
    };
  }

  const db = getPostgresDb();
  await ensureDraftPoolsTables(db);

  const now = Date.now();
  const meta = await readSyncMeta();
  const lastSuccess = meta?.lastSuccessAt ?? 0;
  const lastAttempt = meta?.lastAttemptAt ?? 0;

  if (!options.force && lastSuccess > 0 && now - lastSuccess < DRAFTS_SYNC_TTL_MS) {
    return {
      synced: false,
      skippedReason: "fresh",
      totalUpstream:
        (meta?.liveCount ?? 0) +
        (meta?.upcomingCount ?? 0) +
        (meta?.endedCount ?? 0),
      liveCount: meta?.liveCount ?? 0,
      upcomingCount: meta?.upcomingCount ?? 0,
      endedCount: meta?.endedCount ?? 0,
      added: 0,
      updated: 0,
      removedUpcoming: 0,
      activeAndUpcomingPlayerIds: [],
    };
  }

  if (
    options.force &&
    !options.ignoreCooldown &&
    lastAttempt > 0 &&
    now - lastAttempt < DRAFTS_MANUAL_COOLDOWN_MS
  ) {
    return {
      synced: false,
      skippedReason: "cooldown",
      totalUpstream:
        (meta?.liveCount ?? 0) +
        (meta?.upcomingCount ?? 0) +
        (meta?.endedCount ?? 0),
      liveCount: meta?.liveCount ?? 0,
      upcomingCount: meta?.upcomingCount ?? 0,
      endedCount: meta?.endedCount ?? 0,
      added: 0,
      updated: 0,
      removedUpcoming: 0,
      activeAndUpcomingPlayerIds: [],
    };
  }

  try {
    const html = await fetchFcmhubDraftsHtml();
    const parsed = parseFcmhubDraftsHtml(html);
    await refineProgramIdsFromStoredPlayers(db, parsed.drafts);

    const existingRows = await db.select().from(draftPools);
    const existingBySlug = new Map(existingRows.map((row) => [row.slug, row]));
    const existingBySourceSlug = new Map(
      existingRows.map((row) => [row.sourceSlug, row]),
    );
    const upstreamSourceSlugs = new Set<string>();
    const activeAndUpcomingPlayerIds = new Set<string>();

    let added = 0;
    let updated = 0;

    for (const item of parsed.drafts) {
      upstreamSourceSlugs.add(item.sourceSlug);
      if (item.section === "live" || item.section === "upcoming") {
        for (const id of collectPoolAPlayerIds(item)) {
          activeAndUpcomingPlayerIds.add(id);
        }
      }

      const prevBySource = existingBySourceSlug.get(item.sourceSlug);
      if (prevBySource && prevBySource.slug !== item.slug) {
        await db
          .delete(draftPools)
          .where(eq(draftPools.slug, prevBySource.slug));
      }

      const prev = existingBySlug.get(item.slug) ?? prevBySource;
      const nextBackgroundUrl = item.backgroundUrl ?? prev?.backgroundUrl ?? null;
      const nextThemeColor = item.themeColor ?? prev?.themeColor ?? null;
      const serializedNext = JSON.stringify({
        sourceSlug: item.sourceSlug,
        programId: item.programId,
        titleEn: item.titleEn,
        titleVi: item.titleVi,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        backgroundUrl: nextBackgroundUrl,
        themeColor: nextThemeColor,
        poolA: sanitizePoolA(item.poolA),
      });
      const serializedPrev = prev
        ? JSON.stringify({
            sourceSlug: prev.sourceSlug,
            programId: prev.programId,
            titleEn: prev.titleEn,
            titleVi: prev.titleVi,
            startsAt: prev.startsAt,
            endsAt: prev.endsAt,
            backgroundUrl: prev.backgroundUrl ?? null,
            themeColor: prev.themeColor ?? null,
            poolA: sanitizePoolA(prev.poolA),
          })
        : null;

      await upsertDraftRow(db, item, prev?.firstSeenAt ?? now, now, prev);
      if (!prev) {
        added += 1;
      } else if (serializedPrev !== serializedNext) {
        updated += 1;
      }
    }

    // Remove future drafts that were withdrawn/replaced upstream before starting.
    let removedUpcoming = 0;
    for (const prev of existingRows) {
      if (
        Date.parse(prev.startsAt) > now &&
        !upstreamSourceSlugs.has(prev.sourceSlug)
      ) {
        await db.delete(draftPools).where(eq(draftPools.slug, prev.slug));
        removedUpcoming += 1;
      }
    }

    await db
      .insert(draftPoolsSyncMeta)
      .values({
        id: SYNC_META_ID,
        lastAttemptAt: now,
        lastSuccessAt: now,
        liveCount: parsed.liveCount,
        upcomingCount: parsed.upcomingCount,
        endedCount: parsed.endedCount,
        lastError: null,
      })
      .onConflictDoUpdate({
        target: draftPoolsSyncMeta.id,
        set: {
          lastAttemptAt: now,
          lastSuccessAt: now,
          liveCount: parsed.liveCount,
          upcomingCount: parsed.upcomingCount,
          endedCount: parsed.endedCount,
          lastError: null,
        },
      });

    return {
      synced: true,
      totalUpstream: parsed.drafts.length,
      liveCount: parsed.liveCount,
      upcomingCount: parsed.upcomingCount,
      endedCount: parsed.endedCount,
      added,
      updated,
      removedUpcoming,
      activeAndUpcomingPlayerIds: [...activeAndUpcomingPlayerIds],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .insert(draftPoolsSyncMeta)
      .values({
        id: SYNC_META_ID,
        lastAttemptAt: now,
        lastSuccessAt: meta?.lastSuccessAt ?? null,
        liveCount: meta?.liveCount ?? 0,
        upcomingCount: meta?.upcomingCount ?? 0,
        endedCount: meta?.endedCount ?? 0,
        lastError: message.slice(0, 500),
      })
      .onConflictDoUpdate({
        target: draftPoolsSyncMeta.id,
        set: {
          lastAttemptAt: now,
          lastError: message.slice(0, 500),
        },
      });

    return {
      synced: false,
      totalUpstream: 0,
      liveCount: meta?.liveCount ?? 0,
      upcomingCount: meta?.upcomingCount ?? 0,
      endedCount: meta?.endedCount ?? 0,
      added: 0,
      updated: 0,
      removedUpcoming: 0,
      activeAndUpcomingPlayerIds: [],
      error: message,
    };
  }
}

/**
 * Single-flight sync from vn.fcmhub.com/drafts into Postgres.
 */
export function syncDraftsFromFcmhub(
  options: { force?: boolean; ignoreCooldown?: boolean } = {},
): Promise<SyncDraftsResult> {
  if (!inflightSync) {
    inflightSync = runSyncOnce(options).finally(() => {
      inflightSync = undefined;
    });
  }
  return inflightSync;
}

/**
 * Re-check stored drafts that still carry a cross-event fallback program
 * (`PROGRAM_ICONS` / `PROGRAM_HEROS8` / `PROGRAM_HOFS`) after new players and
 * `event_program_id` links have been ingested in the same sync run.
 */
export async function reconcileStoredDraftProgramIds(): Promise<number> {
  if (!isPostgresConfigured()) {
    return 0;
  }
  const db = getPostgresDb();
  await ensureDraftPoolsTables(db);
  const rows = await db.select().from(draftPools);
  const candidates = rows.filter((row) =>
    CROSS_EVENT_KEYS.has(normalizeProgramKey(row.programId)),
  );
  if (candidates.length === 0) {
    return 0;
  }

  const drafts: ParsedFcmhubDraft[] = candidates.map((row) => ({
    ...rowToDraftConfig(row),
    sourceSlug: row.sourceSlug,
    section: "live",
  }));
  await refineProgramIdsFromStoredPlayers(db, drafts);

  let updated = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    const prev = candidates[i]!;
    const next = drafts[i]!;
    if (next.programId !== prev.programId) {
      await db
        .update(draftPools)
        .set({ programId: next.programId })
        .where(eq(draftPools.slug, prev.slug));
      updated += 1;
    }
  }
  return updated;
}

/**
 * Read all stored draft configurations from Postgres. If the table has never
 * been seeded yet, attempts one initial sync from FCMHub before returning.
 */
export async function readStoredDraftConfigs(): Promise<DraftConfig[]> {
  if (!isPostgresConfigured()) {
    return [];
  }
  const db = getPostgresDb();
  await ensureDraftPoolsTables(db);
  let rows = await db.select().from(draftPools);
  if (rows.length === 0) {
    await syncDraftsFromFcmhub({ force: false });
    rows = await db.select().from(draftPools);
  }
  return rows.map(rowToDraftConfig);
}
