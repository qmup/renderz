import { desc, eq } from "drizzle-orm";
import { isPostgresConfigured } from "@/db/database-config";
import { getPostgresDb } from "@/db/postgres";
import {
  redeemCodes,
  redeemCodesSyncMeta,
  type RedeemCodeStatus,
} from "@/db/postgres-schema";
import { ensureRedeemCodesTables } from "@/db/redeem-codes-table";
import {
  FCMHUB_VN_CODES_URL,
  parseFcmhubCodesHtml,
  type ParsedFcmhubCode,
} from "@/lib/codes/fcmhub-parser";

const SYNC_META_ID = "fcmhub_vn";
/** Auto-sync on page / API visits when last successful sync is older than 10 minutes. */
export const REDEEM_CODES_SYNC_TTL_MS = 10 * 60 * 1000;
/** Cooldown for manual public refresh button so upstream is never hammered. */
export const REDEEM_CODES_MANUAL_COOLDOWN_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 8_000;

export type RedeemCodeItem = {
  code: string;
  sourceId?: string;
  reward: string;
  link?: string;
  status: RedeemCodeStatus;
  startsAt?: number;
  endsAt?: number;
  sourceUpdatedAt?: number;
  firstSeenAt: number;
  syncedAt: number;
};

export type RedeemCodesSnapshot = {
  active: RedeemCodeItem[];
  expired: RedeemCodeItem[];
  lastSyncedAt?: number;
  sourceUpdatedAt?: number;
  lastError?: string;
};

export type SyncRedeemCodesResult = {
  synced: boolean;
  skippedReason?: "fresh" | "cooldown" | "no_db";
  parsedVia?: "turbo-stream" | "html";
  totalUpstream: number;
  added: number;
  updated: number;
  expiredRemoved: number;
  activeCount: number;
  expiredCount: number;
  error?: string;
};

let inflightSync: Promise<SyncRedeemCodesResult> | undefined;

function rowToItem(row: typeof redeemCodes.$inferSelect): RedeemCodeItem {
  return {
    code: row.code,
    sourceId: row.sourceId ?? undefined,
    reward: row.reward,
    link: row.link ?? undefined,
    status: row.status === "expired" ? "expired" : "active",
    startsAt: row.startsAt ?? undefined,
    endsAt: row.endsAt ?? undefined,
    sourceUpdatedAt: row.sourceUpdatedAt ?? undefined,
    firstSeenAt: row.firstSeenAt,
    syncedAt: row.syncedAt,
  };
}

async function fetchFcmhubCodesHtml(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(FCMHUB_VN_CODES_URL, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`FCMHub /codes returned HTTP ${response.status}`);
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
    .from(redeemCodesSyncMeta)
    .where(eq(redeemCodesSyncMeta.id, SYNC_META_ID))
    .limit(1);
  return rows[0] ?? null;
}

async function runSyncOnce(options: {
  force?: boolean;
  ignoreCooldown?: boolean;
}): Promise<SyncRedeemCodesResult> {
  if (!isPostgresConfigured()) {
    return {
      synced: false,
      skippedReason: "no_db",
      totalUpstream: 0,
      added: 0,
      updated: 0,
      expiredRemoved: 0,
      activeCount: 0,
      expiredCount: 0,
    };
  }

  const db = getPostgresDb();
  await ensureRedeemCodesTables(db);

  const now = Date.now();
  const meta = await readSyncMeta();
  const lastSuccess = meta?.lastSuccessAt ?? 0;
  const lastAttempt = meta?.lastAttemptAt ?? 0;

  if (!options.force && lastSuccess > 0 && now - lastSuccess < REDEEM_CODES_SYNC_TTL_MS) {
    return {
      synced: false,
      skippedReason: "fresh",
      totalUpstream: (meta?.activeCount ?? 0) + (meta?.expiredCount ?? 0),
      added: 0,
      updated: 0,
      expiredRemoved: 0,
      activeCount: meta?.activeCount ?? 0,
      expiredCount: meta?.expiredCount ?? 0,
    };
  }

  if (
    options.force &&
    !options.ignoreCooldown &&
    lastAttempt > 0 &&
    now - lastAttempt < REDEEM_CODES_MANUAL_COOLDOWN_MS
  ) {
    return {
      synced: false,
      skippedReason: "cooldown",
      totalUpstream: (meta?.activeCount ?? 0) + (meta?.expiredCount ?? 0),
      added: 0,
      updated: 0,
      expiredRemoved: 0,
      activeCount: meta?.activeCount ?? 0,
      expiredCount: meta?.expiredCount ?? 0,
    };
  }

  try {
    const html = await fetchFcmhubCodesHtml();
    const parsed = parseFcmhubCodesHtml(html);

    const existingRows = await db.select().from(redeemCodes);
    const existingByCode = new Map(existingRows.map((row) => [row.code, row]));
    const upstreamCodes = new Set<string>();

    let added = 0;
    let updated = 0;

    for (const item of parsed.codes) {
      upstreamCodes.add(item.code);
      const prev = existingByCode.get(item.code);
      const changed =
        !prev ||
        prev.reward !== item.reward ||
        prev.status !== item.status ||
        (prev.link ?? undefined) !== item.link ||
        (prev.sourceId ?? undefined) !== item.sourceId ||
        (prev.startsAt ?? undefined) !== item.startsAt ||
        (prev.endsAt ?? undefined) !== item.endsAt ||
        (prev.sourceUpdatedAt ?? undefined) !== item.sourceUpdatedAt;

      await upsertCodeRow(db, item, prev?.firstSeenAt ?? now, now);
      if (!prev) {
        added += 1;
      } else if (changed) {
        updated += 1;
      }
    }

    // If a previously-active code is no longer listed as active on FCMHub, mark it expired
    // so stale codes never stay stuck as active.
    let expiredRemoved = 0;
    for (const prev of existingRows) {
      if (prev.status === "active" && !upstreamCodes.has(prev.code)) {
        await db
          .update(redeemCodes)
          .set({ status: "expired", syncedAt: now })
          .where(eq(redeemCodes.code, prev.code));
        expiredRemoved += 1;
      }
    }

    const finalRows = await db.select().from(redeemCodes);
    const activeCount = finalRows.filter((row) => row.status === "active").length;
    const expiredCount = finalRows.length - activeCount;

    await db
      .insert(redeemCodesSyncMeta)
      .values({
        id: SYNC_META_ID,
        lastAttemptAt: now,
        lastSuccessAt: now,
        sourceUpdatedAt: parsed.sourceUpdatedAt ?? meta?.sourceUpdatedAt ?? null,
        activeCount,
        expiredCount,
        lastError: null,
      })
      .onConflictDoUpdate({
        target: redeemCodesSyncMeta.id,
        set: {
          lastAttemptAt: now,
          lastSuccessAt: now,
          sourceUpdatedAt: parsed.sourceUpdatedAt ?? meta?.sourceUpdatedAt ?? null,
          activeCount,
          expiredCount,
          lastError: null,
        },
      });

    return {
      synced: true,
      parsedVia: parsed.parsedVia,
      totalUpstream: parsed.codes.length,
      added,
      updated,
      expiredRemoved,
      activeCount,
      expiredCount,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .insert(redeemCodesSyncMeta)
      .values({
        id: SYNC_META_ID,
        lastAttemptAt: now,
        lastSuccessAt: meta?.lastSuccessAt ?? null,
        sourceUpdatedAt: meta?.sourceUpdatedAt ?? null,
        activeCount: meta?.activeCount ?? 0,
        expiredCount: meta?.expiredCount ?? 0,
        lastError: message.slice(0, 500),
      })
      .onConflictDoUpdate({
        target: redeemCodesSyncMeta.id,
        set: {
          lastAttemptAt: now,
          lastError: message.slice(0, 500),
        },
      });

    return {
      synced: false,
      totalUpstream: 0,
      added: 0,
      updated: 0,
      expiredRemoved: 0,
      activeCount: meta?.activeCount ?? 0,
      expiredCount: meta?.expiredCount ?? 0,
      error: message,
    };
  }
}

async function upsertCodeRow(
  db: ReturnType<typeof getPostgresDb>,
  item: ParsedFcmhubCode,
  firstSeenAt: number,
  now: number,
) {
  await db
    .insert(redeemCodes)
    .values({
      code: item.code,
      sourceId: item.sourceId ?? null,
      reward: item.reward,
      link: item.link ?? null,
      status: item.status,
      startsAt: item.startsAt ?? null,
      endsAt: item.endsAt ?? null,
      sourceUpdatedAt: item.sourceUpdatedAt ?? null,
      firstSeenAt,
      syncedAt: now,
    })
    .onConflictDoUpdate({
      target: redeemCodes.code,
      set: {
        sourceId: item.sourceId ?? null,
        reward: item.reward,
        link: item.link ?? null,
        status: item.status,
        startsAt: item.startsAt ?? null,
        endsAt: item.endsAt ?? null,
        sourceUpdatedAt: item.sourceUpdatedAt ?? null,
        syncedAt: now,
      },
    });
}

/**
 * Single-flight sync from vn.fcmhub.com/codes into Postgres.
 * Safe to invoke on page loads (respects 10-min TTL) and manual/scheduled triggers.
 */
export function syncRedeemCodesFromFcmhub(
  options: { force?: boolean; ignoreCooldown?: boolean } = {},
): Promise<SyncRedeemCodesResult> {
  if (!inflightSync) {
    inflightSync = runSyncOnce(options).finally(() => {
      inflightSync = undefined;
    });
  }
  return inflightSync;
}

export async function readRedeemCodesSnapshot(): Promise<RedeemCodesSnapshot> {
  if (!isPostgresConfigured()) {
    return { active: [], expired: [] };
  }
  const db = getPostgresDb();
  await ensureRedeemCodesTables(db);

  const [rows, meta] = await Promise.all([
    db
      .select()
      .from(redeemCodes)
      .orderBy(desc(redeemCodes.sourceUpdatedAt), desc(redeemCodes.firstSeenAt)),
    readSyncMeta(),
  ]);

  const items = rows.map(rowToItem);
  const active = items.filter((item) => item.status === "active");
  const expired = items.filter((item) => item.status === "expired");

  const latestCodeUpdated = items.reduce<number | undefined>((max, item) => {
    if (item.sourceUpdatedAt === undefined) return max;
    return max === undefined || item.sourceUpdatedAt > max
      ? item.sourceUpdatedAt
      : max;
  }, undefined);

  return {
    active,
    expired,
    lastSyncedAt: meta?.lastSuccessAt ?? undefined,
    sourceUpdatedAt: meta?.sourceUpdatedAt ?? latestCodeUpdated,
    lastError: meta?.lastError ?? undefined,
  };
}

/**
 * Load all redeem codes from Postgres, automatically syncing from vn.fcmhub.com/codes
 * if the stored snapshot is stale (> 10 minutes) or not yet seeded.
 */
export async function loadRedeemCodes(): Promise<RedeemCodesSnapshot> {
  await syncRedeemCodesFromFcmhub({ force: false });
  return readRedeemCodesSnapshot();
}
