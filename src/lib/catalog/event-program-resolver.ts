import { and, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import {
  CROSS_EVENT_PROGRAM_IDS,
  eventProgramIdFor,
  extractEventSubtitlePrefix,
  isCrossEventProgram,
} from "@/lib/catalog/programs";

const BASE_NON_EVENT_PROGRAMS = [
  ...CROSS_EVENT_PROGRAM_IDS,
  "FC_BASE_GOLD",
  "FC_BASE_SILVER",
];

/**
 * Resolve `event_program_id` for a cross-event (Icon / Hero / Classic) card.
 * Uses the static catalog first, then dynamically matches the card's subtitle
 * prefix (e.g. "winter wonders 27") against existing non-cross-event programs
 * in Postgres so brand-new events work automatically before hardcoding.
 */
export async function resolveEventProgramIdWithDbFallback(
  db: PostgresDatabase,
  card: {
    programId?: string | null;
    programName?: string | null;
    addedAt?: number | null;
  },
): Promise<string | undefined> {
  const staticMatch = eventProgramIdFor({
    programId: card.programId ?? undefined,
    programName: card.programName ?? undefined,
    addedAt: card.addedAt ?? undefined,
  });
  if (staticMatch) {
    return staticMatch;
  }
  if (!isCrossEventProgram(card.programId)) {
    return undefined;
  }
  const prefix = extractEventSubtitlePrefix(card.programName);
  if (!prefix) {
    return undefined;
  }
  const likePattern = `${prefix.replace(/[%_\\]/g, "\\$&")} %`;
  const rows = await db.execute<{ program_id: string; program_name: string | null }>(sql`
    SELECT program_id, MAX(program_name) AS program_name
    FROM players
    WHERE program_id IS NOT NULL
      AND program_id NOT IN (${sql.join(
        BASE_NON_EVENT_PROGRAMS.map((id) => sql`${id}`),
        sql`, `,
      )})
      AND program_name IS NOT NULL
      AND lower(program_name) LIKE ${likePattern} ESCAPE '\'
    GROUP BY program_id
    ORDER BY MAX(added_at) DESC NULLS LAST, COUNT(*) DESC
    LIMIT 10
  `);
  for (const row of rows.rows) {
    if (extractEventSubtitlePrefix(row.program_name) === prefix) {
      return row.program_id;
    }
  }
  return undefined;
}

/**
 * Backfill `event_program_id` for cross-event (Icon / Hero / Classic) cards
 * whose `event_program_id` is currently NULL, using both the static catalog and
 * dynamic subtitle-prefix matching against regular event cards in Postgres.
 *
 * When `targetProgramIds` is provided, only updates cards that resolve to one
 * of those program IDs.
 */
export async function backfillMissingEventProgramIds(
  db: PostgresDatabase,
  targetProgramIds?: readonly string[],
): Promise<number> {
  const targetSet =
    targetProgramIds && targetProgramIds.length > 0
      ? new Set(targetProgramIds)
      : null;

  // Build prefix -> newest regular program_id map from existing non-cross-event cards.
  const regularWhere = targetSet
    ? and(
        inArray(players.programId, [...targetSet]),
        isNotNull(players.programName),
      )
    : and(
        isNotNull(players.programId),
        notInArray(players.programId, BASE_NON_EVENT_PROGRAMS),
        isNotNull(players.programName),
      );

  const regularGroups = await db.execute<{
    program_id: string;
    program_name: string;
    max_added: string | null;
  }>(sql`
    SELECT
      program_id,
      program_name,
      MAX(added_at)::text AS max_added
    FROM players
    WHERE ${regularWhere}
    GROUP BY program_id, program_name
    ORDER BY MAX(added_at) DESC NULLS LAST, COUNT(*) DESC
  `);

  const prefixToProgram = new Map<string, string>();
  for (const row of regularGroups.rows) {
    const prefix = extractEventSubtitlePrefix(row.program_name);
    if (prefix && !prefixToProgram.has(prefix)) {
      prefixToProgram.set(prefix, row.program_id);
    }
  }

  const candidates = await db
    .select({
      id: players.id,
      programId: players.programId,
      programName: players.programName,
      addedAt: players.addedAt,
    })
    .from(players)
    .where(
      and(
        inArray(players.programId, [...CROSS_EVENT_PROGRAM_IDS]),
        isNull(players.eventProgramId),
        isNotNull(players.programName),
      ),
    );

  const updates: Array<{ id: string; eventProgramId: string }> = [];
  for (const card of candidates) {
    let resolved = eventProgramIdFor({
      programId: card.programId ?? undefined,
      programName: card.programName ?? undefined,
      addedAt: card.addedAt ?? undefined,
    });
    if (!resolved) {
      const prefix = extractEventSubtitlePrefix(card.programName);
      if (prefix) {
        resolved = prefixToProgram.get(prefix);
      }
    }
    if (!resolved) {
      continue;
    }
    if (targetSet && !targetSet.has(resolved)) {
      continue;
    }
    updates.push({ id: card.id, eventProgramId: resolved });
  }

  if (updates.length === 0) {
    return 0;
  }

  const SLICE = 400;
  let updated = 0;
  for (let i = 0; i < updates.length; i += SLICE) {
    const chunk = updates.slice(i, i + SLICE);
    const values = sql.join(
      chunk.map((item) => sql`(${item.id}, ${item.eventProgramId}::text)`),
      sql`, `,
    );
    const result = await db.execute(sql`
      UPDATE players AS p
      SET event_program_id = v.event_program_id
      FROM (VALUES ${values}) AS v(id, event_program_id)
      WHERE p.id = v.id
        AND p.event_program_id IS NULL
    `);
    updated += result.rowCount ?? 0;
  }

  return updated;
}
