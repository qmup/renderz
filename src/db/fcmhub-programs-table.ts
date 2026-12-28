import { asc, notInArray, sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";
import { fcmhubPrograms } from "@/db/postgres-schema";
import { normalizeProgramKey } from "@/lib/catalog/programs";
import type { FcmhubProgramTile } from "@/lib/providers/fcmhub/player-parser";

const CREATE_FCMHUB_PROGRAMS_TABLE = `
CREATE TABLE IF NOT EXISTS fcmhub_programs (
  program_id text PRIMARY KEY,
  slug text NOT NULL,
  name text NOT NULL,
  logo_url text,
  sort_order integer NOT NULL DEFAULT 0,
  synced_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fcmhub_programs_sort_order ON fcmhub_programs (sort_order);
`;

const CACHE_TTL_MS = 5 * 60 * 1000;

let pendingEnsure: Promise<void> | undefined;
let cachedKeys: { keys: Set<string>; expiresAt: number } | undefined;

export function ensureFcmhubProgramsTable(db: PostgresDatabase): Promise<void> {
  if (!pendingEnsure) {
    pendingEnsure = db
      .execute(sql.raw(CREATE_FCMHUB_PROGRAMS_TABLE))
      .then(() => undefined)
      .catch((error: unknown) => {
        pendingEnsure = undefined;
        throw error;
      });
  }
  return pendingEnsure;
}

export function clearFcmhubProgramsCache(): void {
  cachedKeys = undefined;
}

/**
 * Persist the full set of programs discovered from `https://vn.fcmhub.com/programs`.
 * Replaces removed entries only when a full catalog sweep (at least 20 tiles) succeeds.
 */
export async function saveFcmhubPrograms(
  db: PostgresDatabase,
  tiles: readonly FcmhubProgramTile[],
  syncedAt = Date.now(),
): Promise<number> {
  if (tiles.length === 0) {
    return 0;
  }
  await ensureFcmhubProgramsTable(db);

  const uniqueById = new Map<string, { tile: FcmhubProgramTile; order: number }>();
  for (const [index, tile] of tiles.entries()) {
    if (!uniqueById.has(tile.programId)) {
      uniqueById.set(tile.programId, { tile, order: index });
    }
  }
  const rows = [...uniqueById.values()];

  await db.transaction(async (tx) => {
    for (const { tile, order } of rows) {
      await tx
        .insert(fcmhubPrograms)
        .values({
          programId: tile.programId,
          slug: tile.slug,
          name: tile.name,
          logoUrl: tile.logoUrl ?? null,
          sortOrder: order,
          syncedAt,
        })
        .onConflictDoUpdate({
          target: fcmhubPrograms.programId,
          set: {
            slug: tile.slug,
            name: tile.name,
            logoUrl: tile.logoUrl ?? null,
            sortOrder: order,
            syncedAt,
          },
        });
    }

    if (rows.length >= 20) {
      const keepIds = rows.map((entry) => entry.tile.programId);
      await tx
        .delete(fcmhubPrograms)
        .where(notInArray(fcmhubPrograms.programId, keepIds));
    }
  });

  clearFcmhubProgramsCache();
  return rows.length;
}

/**
 * Load normalized program keys present on `https://vn.fcmhub.com/programs`.
 * Returns null if the table has not been populated yet so callers fall back to
 * the static snapshot in `programs.ts`.
 */
export async function loadFcmhubProgramKeys(
  db: PostgresDatabase,
): Promise<ReadonlySet<string> | null> {
  const now = Date.now();
  if (cachedKeys && cachedKeys.expiresAt > now) {
    return cachedKeys.keys;
  }
  try {
    await ensureFcmhubProgramsTable(db);
    const rows = await db
      .select({ programId: fcmhubPrograms.programId })
      .from(fcmhubPrograms)
      .orderBy(asc(fcmhubPrograms.sortOrder));
    if (rows.length === 0) {
      return null;
    }
    const keys = new Set(rows.map((row) => normalizeProgramKey(row.programId)));
    cachedKeys = { keys, expiresAt: now + CACHE_TTL_MS };
    return keys;
  } catch {
    return null;
  }
}
