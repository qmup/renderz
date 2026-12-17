import { desc } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";
import { vnOvrAuditLogs, type VnAuditAction } from "@/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "@/db/vn-lock-guard";

export type RecordVnAuditLogInput = {
  action: VnAuditAction;
  source?: "admin_ui" | "cli" | "sync";
  summary: string;
  programIds?: string[];
  ovrOffset?: number | null;
  affectedCount?: number;
  playerId?: string | null;
  playerName?: string | null;
  previousRating?: number | null;
  newRating?: number | null;
  details?: Record<string, unknown>;
  createdAt?: number;
};

export type VnAuditLogRecord = {
  id: number;
  action: VnAuditAction;
  source: string;
  summary: string;
  programIds: string[];
  ovrOffset: number | null;
  affectedCount: number;
  playerId: string | null;
  playerName: string | null;
  previousRating: number | null;
  newRating: number | null;
  details: Record<string, unknown>;
  createdAt: number;
};

export async function recordVnAuditLog(
  db: PostgresDatabase,
  entry: RecordVnAuditLogInput,
): Promise<void> {
  await ensureVnProtectionAndAuditSchema(db);
  await db.insert(vnOvrAuditLogs).values({
    action: entry.action,
    source: entry.source ?? "admin_ui",
    summary: entry.summary,
    programIds: entry.programIds ?? [],
    ovrOffset: entry.ovrOffset ?? null,
    affectedCount: entry.affectedCount ?? 0,
    playerId: entry.playerId ?? null,
    playerName: entry.playerName ?? null,
    previousRating: entry.previousRating ?? null,
    newRating: entry.newRating ?? null,
    details: entry.details ?? {},
    createdAt: entry.createdAt ?? Date.now(),
  });
}

export async function listVnAuditLogs(
  db: PostgresDatabase,
  limit = 100,
): Promise<VnAuditLogRecord[]> {
  await ensureVnProtectionAndAuditSchema(db);
  const safeLimit = Math.max(1, Math.min(250, Math.trunc(limit)));
  const rows = await db
    .select()
    .from(vnOvrAuditLogs)
    .orderBy(desc(vnOvrAuditLogs.createdAt), desc(vnOvrAuditLogs.id))
    .limit(safeLimit);
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    source: row.source,
    summary: row.summary,
    programIds: row.programIds ?? [],
    ovrOffset: row.ovrOffset ?? null,
    affectedCount: row.affectedCount,
    playerId: row.playerId ?? null,
    playerName: row.playerName ?? null,
    previousRating: row.previousRating ?? null,
    newRating: row.newRating ?? null,
    details: row.details ?? {},
    createdAt: row.createdAt,
  }));
}
