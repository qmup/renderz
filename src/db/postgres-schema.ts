import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import type {
  AvailableImageKind,
  PlayerImageKind,
  PlayerStat,
  PlayStyle,
  PlayerTrait,
  SkillNode,
} from "@/lib/domain/player";
import type { DraftPoolAEntry } from "@/lib/draft/types";
import type { IngestJobKind, IngestJobStatus } from "@/lib/catalog/repository";

export const players = pgTable(
  "players",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().default(""),
    name: text("name").notNull(),
    rating: integer("rating").notNull(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    commonName: text("common_name"),
    cardName: text("card_name"),
    position: text("position"),
    altPositions: jsonb("alt_positions").$type<string[]>().notNull().default([]),
    programId: text("program_id"),
    programName: text("program_name"),
    // Event an Icon / Hero / Classic card was released for; see eventProgramIdFor.
    eventProgramId: text("event_program_id"),
    clubName: text("club_name"),
    nationName: text("nation_name"),
    leagueName: text("league_name"),
    auctionable: boolean("auctionable"),
    foot: text("foot"),
    weakFoot: text("weak_foot"),
    skillMovesLevel: text("skill_moves_level"),
    heightCm: integer("height_cm"),
    weightKg: integer("weight_kg"),
    workRateAtt: text("work_rate_att"),
    workRateDef: text("work_rate_def"),
    birthday: text("birthday"),
    stats: jsonb("stats").$type<PlayerStat[]>().notNull().default([]),
    totalStats: integer("total_stats"),
    metaRating: doublePrecision("meta_rating"),
    traits: jsonb("traits").$type<PlayerTrait[]>().notNull().default([]),
    playStyles: jsonb("play_styles").$type<PlayStyle[]>().notNull().default([]),
    skills: jsonb("skills").$type<SkillNode[]>().notNull().default([]),
    relatedCardIds: jsonb("related_card_ids").$type<string[]>().notNull().default([]),
    starSigningsBuy: integer("star_signings_buy"),
    starSigningsSell: integer("star_signings_sell"),
    availableImageKinds: jsonb("available_image_kinds")
      .$type<AvailableImageKind[]>()
      .notNull()
      .default([]),
    nameColor: text("name_color"),
    ratingColor: text("rating_color"),
    positionColor: text("position_color"),
    addedAt: bigint("added_at", { mode: "number" }),
    fetchedAt: bigint("fetched_at", { mode: "number" }).notNull(),
    parseVersion: integer("parse_version").notNull(),
    discoveredAt: bigint("discovered_at", { mode: "number" }).notNull(),
    vnBaseRating: integer("vn_base_rating"),
    vnLockedAt: bigint("vn_locked_at", { mode: "number" }),
    archivedAt: bigint("archived_at", { mode: "number" }),
    // Folded name/slug/card fields. Maintained in Postgres; see player-search.ts.
    searchText: text("search_text").generatedAlwaysAs(
      sql`player_search_text("name", "slug", "first_name", "last_name", "common_name", "card_name")`,
    ),
  },
  (table) => [
    index("idx_players_name").on(table.name),
    index("idx_players_rating").on(table.rating),
    index("idx_players_position").on(table.position),
    index("idx_players_program_id").on(table.programId),
    index("idx_players_event_program_id").on(table.eventProgramId),
    index("idx_players_club_name").on(table.clubName),
    index("idx_players_nation_name").on(table.nationName),
    index("idx_players_league_name").on(table.leagueName),
    index("idx_players_auctionable").on(table.auctionable),
    index("idx_players_added_at").on(table.addedAt),
    index("idx_players_fetched_at").on(table.fetchedAt),
    index("idx_players_vn_locked_at").on(table.vnLockedAt),
    index("idx_players_archived_at").on(table.archivedAt),
    index("idx_players_rating_name").on(table.rating, table.name),
    index("idx_players_search_trgm").using(
      "gin",
      sql`${table.searchText} gin_trgm_ops`,
    ),
  ],
);

export const playerAssets = pgTable(
  "player_assets",
  {
    playerId: text("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    kind: text("kind").$type<PlayerImageKind>().notNull(),
    upstreamUrl: text("upstream_url").notNull(),
    fetchedAt: bigint("fetched_at", { mode: "number" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.playerId, table.kind] }),
    index("idx_player_assets_player_id").on(table.playerId),
  ],
);

export const followSyncs = pgTable("follow_syncs", {
  code: text("code").primaryKey(),
  playerIds: jsonb("player_ids").$type<string[]>().notNull().default([]),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const draftPools = pgTable(
  "draft_pools",
  {
    slug: text("slug").primaryKey(),
    sourceSlug: text("source_slug").notNull(),
    programId: text("program_id").notNull(),
    titleEn: text("title_en").notNull(),
    titleVi: text("title_vi").notNull(),
    startsAt: text("starts_at").notNull(),
    endsAt: text("ends_at").notNull(),
    backgroundUrl: text("background_url"),
    themeColor: text("theme_color"),
    poolA: jsonb("pool_a").$type<DraftPoolAEntry[]>().notNull().default([]),
    firstSeenAt: bigint("first_seen_at", { mode: "number" }).notNull(),
    syncedAt: bigint("synced_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("idx_draft_pools_source_slug").on(table.sourceSlug),
    index("idx_draft_pools_ends_at").on(table.endsAt),
  ],
);

export const draftPoolsSyncMeta = pgTable("draft_pools_sync_meta", {
  id: text("id").primaryKey(),
  lastAttemptAt: bigint("last_attempt_at", { mode: "number" }),
  lastSuccessAt: bigint("last_success_at", { mode: "number" }),
  liveCount: integer("live_count").notNull().default(0),
  upcomingCount: integer("upcoming_count").notNull().default(0),
  endedCount: integer("ended_count").notNull().default(0),
  lastError: text("last_error"),
});

export const fcmhubPrograms = pgTable(
  "fcmhub_programs",
  {
    programId: text("program_id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    logoUrl: text("logo_url"),
    sortOrder: integer("sort_order").notNull().default(0),
    syncedAt: bigint("synced_at", { mode: "number" }).notNull(),
  },
  (table) => [index("idx_fcmhub_programs_sort_order").on(table.sortOrder)],
);

export const ingestJobs = pgTable(
  "ingest_jobs",
  {
    id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
    playerId: text("player_id").notNull(),
    slug: text("slug"),
    kind: text("kind").$type<IngestJobKind>().notNull(),
    status: text("status").$type<IngestJobStatus>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    claimedAt: bigint("claimed_at", { mode: "number" }),
    completedAt: bigint("completed_at", { mode: "number" }),
    nextAttemptAt: bigint("next_attempt_at", { mode: "number" }).notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("idx_ingest_jobs_claim").on(table.status, table.nextAttemptAt),
    index("idx_ingest_jobs_player_kind").on(table.playerId, table.kind),
  ],
);

export type VnAuditAction =
  | "program_offset"
  | "program_restore"
  | "player_patch"
  | "player_unlock"
  | "custom_player"
  | "cli_override"
  | "sync_auto_offset";

export const vnProgramOvrRules = pgTable("vn_program_ovr_rules", {
  programId: text("program_id").primaryKey(),
  ovrOffset: integer("ovr_offset").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const vnOvrAuditLogs = pgTable(
  "vn_ovr_audit_logs",
  {
    id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
    action: text("action").$type<VnAuditAction>().notNull(),
    source: text("source").notNull().default("admin_ui"),
    summary: text("summary").notNull(),
    programIds: jsonb("program_ids").$type<string[]>().notNull().default([]),
    ovrOffset: integer("ovr_offset"),
    affectedCount: integer("affected_count").notNull().default(0),
    playerId: text("player_id"),
    playerName: text("player_name"),
    previousRating: integer("previous_rating"),
    newRating: integer("new_rating"),
    details: jsonb("details")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (table) => [
    index("idx_vn_ovr_audit_logs_created_at").on(table.createdAt),
    index("idx_vn_ovr_audit_logs_player_id").on(table.playerId),
  ],
);
