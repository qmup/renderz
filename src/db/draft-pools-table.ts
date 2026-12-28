import { sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";

const CREATE_DRAFT_POOLS_TABLES = `
CREATE TABLE IF NOT EXISTS draft_pools (
  slug text PRIMARY KEY,
  source_slug text NOT NULL,
  program_id text NOT NULL,
  title_en text NOT NULL,
  title_vi text NOT NULL,
  starts_at text NOT NULL,
  ends_at text NOT NULL,
  background_url text,
  theme_color text,
  pool_a jsonb NOT NULL DEFAULT '[]'::jsonb,
  first_seen_at bigint NOT NULL,
  synced_at bigint NOT NULL
);
ALTER TABLE draft_pools ADD COLUMN IF NOT EXISTS background_url text;
ALTER TABLE draft_pools ADD COLUMN IF NOT EXISTS theme_color text;
CREATE INDEX IF NOT EXISTS idx_draft_pools_source_slug ON draft_pools (source_slug);
CREATE INDEX IF NOT EXISTS idx_draft_pools_ends_at ON draft_pools (ends_at);

CREATE TABLE IF NOT EXISTS draft_pools_sync_meta (
  id text PRIMARY KEY,
  last_attempt_at bigint,
  last_success_at bigint,
  live_count integer NOT NULL DEFAULT 0,
  upcoming_count integer NOT NULL DEFAULT 0,
  ended_count integer NOT NULL DEFAULT 0,
  last_error text
);
`;

let pending: Promise<void> | undefined;

/** Idempotent DDL helper so /drafts and CLI sync scripts work without manual migration. */
export function ensureDraftPoolsTables(db: PostgresDatabase): Promise<void> {
  if (!pending) {
    pending = db
      .execute(sql.raw(CREATE_DRAFT_POOLS_TABLES))
      .then(() => undefined)
      .catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}
