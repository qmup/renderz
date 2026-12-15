import { sql } from "drizzle-orm";
import type { PostgresDatabase } from "@/db/postgres";

const CREATE_REDEEM_CODES_TABLES = `
CREATE TABLE IF NOT EXISTS redeem_codes (
  code text PRIMARY KEY,
  source_id text,
  reward text NOT NULL DEFAULT '',
  link text,
  status text NOT NULL DEFAULT 'active',
  starts_at bigint,
  ends_at bigint,
  source_updated_at bigint,
  first_seen_at bigint NOT NULL,
  synced_at bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_redeem_codes_status ON redeem_codes (status);
CREATE INDEX IF NOT EXISTS idx_redeem_codes_source_updated_at ON redeem_codes (source_updated_at);

CREATE TABLE IF NOT EXISTS redeem_codes_sync_meta (
  id text PRIMARY KEY,
  last_attempt_at bigint,
  last_success_at bigint,
  source_updated_at bigint,
  active_count integer NOT NULL DEFAULT 0,
  expired_count integer NOT NULL DEFAULT 0,
  last_error text
);
`;

let pending: Promise<void> | undefined;

/** Idempotent DDL helper so /codes and CLI sync scripts work without manual migration. */
export function ensureRedeemCodesTables(db: PostgresDatabase): Promise<void> {
  if (!pending) {
    pending = db
      .execute(sql.raw(CREATE_REDEEM_CODES_TABLES))
      .then(() => undefined)
      .catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}
