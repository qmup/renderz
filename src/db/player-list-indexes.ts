import { sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";

/**
 * Indexes the listing sort and facet filters need. Idempotent.
 * CREATE INDEX CONCURRENTLY stays out of the web app; the scheduled catalog
 * sync calls this before it writes.
 */
const RETIRED_INDEXES = ["idx_players_added_utc_day"] as const;

const LIST_INDEXES: ReadonlyArray<{ name: string; ddl: string }> = [
  {
    name: "idx_players_rating_added_desc",
    ddl: `create index concurrently if not exists idx_players_rating_added_desc on players (rating desc, added_at desc nulls last, name asc, id asc)`,
  },
  {
    name: "idx_players_added_desc",
    ddl: `create index concurrently if not exists idx_players_added_desc on players (added_at desc nulls last, rating desc, name asc, id asc)`,
  },
  {
    name: "idx_players_program_id",
    ddl: `create index concurrently if not exists idx_players_program_id on players (program_id)`,
  },
  {
    name: "idx_players_event_program_id",
    ddl: `create index concurrently if not exists idx_players_event_program_id on players (event_program_id)`,
  },
  {
    name: "idx_players_club_name",
    ddl: `create index concurrently if not exists idx_players_club_name on players (club_name)`,
  },
  {
    name: "idx_players_nation_name",
    ddl: `create index concurrently if not exists idx_players_nation_name on players (nation_name)`,
  },
  {
    name: "idx_players_league_name",
    ddl: `create index concurrently if not exists idx_players_league_name on players (league_name)`,
  },
  {
    name: "idx_players_auctionable",
    ddl: `create index concurrently if not exists idx_players_auctionable on players (auctionable)`,
  },
  {
    name: "idx_players_fetched_at",
    ddl: `create index concurrently if not exists idx_players_fetched_at on players (fetched_at desc, rating desc, id asc)`,
  },
  {
    name: "idx_players_vn_locked_at",
    ddl: `create index concurrently if not exists idx_players_vn_locked_at on players (vn_locked_at)`,
  },
  {
    name: "idx_players_archived_at",
    ddl: `create index concurrently if not exists idx_players_archived_at on players (archived_at)`,
  },
];

let pending: Promise<void> | undefined;

export function ensurePlayerListIndexes(db: PostgresDatabase): Promise<void> {
  if (!pending) {
    pending = applyPlayerListIndexes(db).catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}

async function applyPlayerListIndexes(db: PostgresDatabase): Promise<void> {
  for (const name of RETIRED_INDEXES) {
    await db.execute(sql.raw(`drop index concurrently if exists ${name}`));
  }
  const existing = await db.execute<{ indexname: string }>(sql`
    select indexname
    from pg_indexes
    where schemaname = 'public'
      and indexname in (${sql.join(
        LIST_INDEXES.map((index) => sql`${index.name}`),
        sql`, `,
      )})
  `);
  const present = new Set(existing.rows.map((row) => row.indexname));
  for (const index of LIST_INDEXES) {
    if (present.has(index.name)) {
      continue;
    }
    await db.execute(sql.raw(index.ddl));
  }
}
