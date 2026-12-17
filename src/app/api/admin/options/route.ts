import { sql } from "drizzle-orm";
import { getPostgresDb } from "@/db/postgres";
import { requireAdmin } from "@/lib/admin/auth";
import { listProgramOvrRules } from "@/lib/admin/program-ovr-rules";
import {
  normalizeProgramKey,
  programEventLabel,
  programEventOrder,
} from "@/lib/catalog/programs";

export const runtime = "nodejs";

export type AdminPlayStyleOption = {
  id: string;
  key?: string;
  name: string;
  description?: string;
};

export type AdminTraitOption = {
  id: string;
  key?: string;
  name: string;
};

export type AdminProgramOption = {
  id: string;
  label: string;
  totalCount: number;
  lockedCount: number;
  autoOvrOffset: number | null;
};

type CachedOptions = {
  expiresAt: number;
  playStyles: AdminPlayStyleOption[];
  traits: AdminTraitOption[];
  programs: AdminProgramOption[];
};

let cache: CachedOptions | undefined;
const OPTIONS_TTL_MS = 2 * 60 * 1000;

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }

  const force = new URL(request.url).searchParams.get("refresh") === "1";
  const now = Date.now();
  if (!force && cache && cache.expiresAt > now) {
    return Response.json({
      playStyles: cache.playStyles,
      traits: cache.traits,
      programs: cache.programs,
    });
  }

  const db = getPostgresDb();

  const [psResult, trResult, progResult, activeRules] = await Promise.all([
    db.execute<{
      id: string;
      key: string | null;
      name: string | null;
      description: string | null;
    }>(sql`
      SELECT DISTINCT ON (elem->>'id')
        elem->>'id' AS id,
        elem->>'key' AS key,
        elem->>'name' AS name,
        elem->>'description' AS description
      FROM players, jsonb_array_elements(play_styles) AS elem
      WHERE elem->>'id' IS NOT NULL
      ORDER BY elem->>'id', (elem->>'name' IS NULL), (elem->>'description' IS NULL)
    `),
    db.execute<{
      id: string;
      key: string | null;
      name: string | null;
    }>(sql`
      SELECT DISTINCT ON (elem->>'id')
        elem->>'id' AS id,
        elem->>'key' AS key,
        elem->>'name' AS name
      FROM players, jsonb_array_elements(traits) AS elem
      WHERE elem->>'id' IS NOT NULL
      ORDER BY elem->>'id', (elem->>'name' IS NULL)
    `),
    db.execute<{
      program_id: string;
      total_count: string;
      locked_count: string;
      max_added: string | null;
    }>(sql`
      SELECT
        COALESCE(event_program_id, program_id) AS program_id,
        COUNT(*)::text AS total_count,
        COUNT(vn_locked_at)::text AS locked_count,
        MAX(added_at)::text AS max_added
      FROM players
      WHERE COALESCE(event_program_id, program_id) IS NOT NULL
        AND archived_at IS NULL
      GROUP BY 1
      ORDER BY MAX(added_at) DESC NULLS LAST, COUNT(*) DESC
      LIMIT 150
    `),
    listProgramOvrRules(db),
  ]);

  const ruleOffsetByProgram = new Map(
    activeRules.map((rule) => [rule.programId, rule.ovrOffset]),
  );

  const playStyles: AdminPlayStyleOption[] = psResult.rows
    .map((row) => ({
      id: row.id,
      key: row.key ?? undefined,
      name: row.name ?? row.key ?? row.id,
      description: row.description ?? undefined,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const traits: AdminTraitOption[] = trResult.rows
    .map((row) => ({
      id: row.id,
      key: row.key ?? undefined,
      name: row.name ?? row.key ?? row.id,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const isHeroOrIcon = (programId: string): boolean => {
    const key = normalizeProgramKey(programId);
    return (
      key === "ICONS" ||
      key === "ICON" ||
      key === "HEROES" ||
      key === "HEROS" ||
      key === "HEROS8" ||
      key === "HEROES8"
    );
  };

  const programs: AdminProgramOption[] = progResult.rows
    .map((row) => ({
      id: row.program_id,
      label: programEventLabel(row.program_id),
      totalCount: Number(row.total_count),
      lockedCount: Number(row.locked_count),
      maxAdded: row.max_added ? Number(row.max_added) : 0,
    }))
    .sort((a, b) => {
      const aBottom = isHeroOrIcon(a.id) ? 1 : 0;
      const bBottom = isHeroOrIcon(b.id) ? 1 : 0;
      if (aBottom !== bBottom) {
        return aBottom - bBottom;
      }
      if (aBottom === 1) {
        // Put Heroes before Icons or keep stable alphabetical at the very end
        return a.label.localeCompare(b.label);
      }
      const orderA = programEventOrder(a.id);
      const orderB = programEventOrder(b.id);
      // Unknown brand-new events (order === -1) sort newest-first at the top
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      if (b.maxAdded !== a.maxAdded) {
        return b.maxAdded - a.maxAdded;
      }
      return b.totalCount - a.totalCount || a.label.localeCompare(b.label);
    })
    .map(({ id, label, totalCount, lockedCount }) => ({
      id,
      label,
      totalCount,
      lockedCount,
      autoOvrOffset: ruleOffsetByProgram.get(id) ?? null,
    }));

  cache = {
    expiresAt: now + OPTIONS_TTL_MS,
    playStyles,
    traits,
    programs,
  };

  return Response.json({ playStyles, traits, programs });
}
