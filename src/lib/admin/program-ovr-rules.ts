import { desc, inArray } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";
import { vnProgramOvrRules } from "@/db/postgres-schema";
import { ensureVnProtectionAndAuditSchema } from "@/db/vn-lock-guard";

export type ProgramOvrRuleRecord = {
  programId: string;
  ovrOffset: number;
  updatedAt: number;
};

/**
 * Pure helper resolving which program OVR rule applies to a card.
 * `eventProgramId` takes precedence over `programId` (matching `resolveTargetVnRating`).
 */
export function matchProgramOvrRule(
  rulesByProgram: ReadonlyMap<string, number>,
  params: { programId?: string | null; eventProgramId?: string | null },
): { programId: string; ovrOffset: number } | null {
  if (params.eventProgramId) {
    const offset = rulesByProgram.get(params.eventProgramId);
    if (offset !== undefined && offset !== 0) {
      return { programId: params.eventProgramId, ovrOffset: offset };
    }
  }
  if (params.programId) {
    const offset = rulesByProgram.get(params.programId);
    if (offset !== undefined && offset !== 0) {
      return { programId: params.programId, ovrOffset: offset };
    }
  }
  return null;
}

export async function listProgramOvrRules(
  db: PostgresDatabase,
): Promise<ProgramOvrRuleRecord[]> {
  await ensureVnProtectionAndAuditSchema(db);
  const rows = await db
    .select({
      programId: vnProgramOvrRules.programId,
      ovrOffset: vnProgramOvrRules.ovrOffset,
      updatedAt: vnProgramOvrRules.updatedAt,
    })
    .from(vnProgramOvrRules)
    .orderBy(desc(vnProgramOvrRules.updatedAt), vnProgramOvrRules.programId);
  return rows.filter((row) => row.ovrOffset !== 0);
}

export async function findProgramOvrRule(
  db: PostgresDatabase,
  params: { programId?: string | null; eventProgramId?: string | null },
): Promise<{ programId: string; ovrOffset: number } | null> {
  const candidates = [params.eventProgramId, params.programId].filter(
    (id): id is string => Boolean(id && id.length > 0),
  );
  if (candidates.length === 0) {
    return null;
  }
  await ensureVnProtectionAndAuditSchema(db);
  const rows = await db
    .select({
      programId: vnProgramOvrRules.programId,
      ovrOffset: vnProgramOvrRules.ovrOffset,
    })
    .from(vnProgramOvrRules)
    .where(inArray(vnProgramOvrRules.programId, [...new Set(candidates)]));
  if (rows.length === 0) {
    return null;
  }
  const byProgram = new Map(rows.map((row) => [row.programId, row.ovrOffset]));
  return matchProgramOvrRule(byProgram, params);
}

/**
 * Persist program-wide auto-offset rules so future cards synced for these
 * programs automatically receive the same OVR offset.
 * Setting `offset === 0` removes the rule for the given programs.
 */
export async function upsertProgramOvrRules(
  db: PostgresDatabase,
  programIds: readonly string[],
  offset: number,
  now = Date.now(),
): Promise<void> {
  const unique = [...new Set(programIds.filter((id) => id.trim().length > 0))];
  if (unique.length === 0) {
    return;
  }
  await ensureVnProtectionAndAuditSchema(db);
  if (offset === 0) {
    await db
      .delete(vnProgramOvrRules)
      .where(inArray(vnProgramOvrRules.programId, unique));
    return;
  }
  for (const programId of unique) {
    await db
      .insert(vnProgramOvrRules)
      .values({
        programId,
        ovrOffset: offset,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: vnProgramOvrRules.programId,
        set: {
          ovrOffset: offset,
          updatedAt: now,
        },
      });
  }
}
