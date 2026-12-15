import { and, asc, desc, eq, isNotNull, like, or, sql, type SQL } from "drizzle-orm";
import { getPostgresDb } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import { requireAdmin } from "@/lib/admin/auth";
import { escapeLike, playerSearchNeedle } from "@/lib/catalog/query-engine";
import { PLAYER_ID_PATTERN } from "@/lib/domain/player";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const lockedOnly = url.searchParams.get("lockedOnly") === "1";
  const archivedOnly = url.searchParams.get("archivedOnly") === "1";
  const rawLimit = Number(url.searchParams.get("limit") ?? 30);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(60, Math.trunc(rawLimit)))
    : 30;

  const parts: SQL[] = [];
  if (lockedOnly) {
    parts.push(isNotNull(players.vnLockedAt));
  }
  if (archivedOnly) {
    parts.push(isNotNull(players.archivedAt));
  }
  if (q.length > 0) {
    if (PLAYER_ID_PATTERN.test(q)) {
      parts.push(
        or(
          eq(players.id, q),
          like(players.id, `${escapeLike(q)}%`),
        )!,
      );
    } else {
      const needle = playerSearchNeedle(q);
      if (needle) {
        parts.push(like(players.searchText, `%${escapeLike(needle)}%`));
      }
    }
  }

  const db = getPostgresDb();
  const rows = await db
    .select({
      id: players.id,
      slug: players.slug,
      name: players.name,
      cardName: players.cardName,
      rating: players.rating,
      vnBaseRating: players.vnBaseRating,
      vnLockedAt: players.vnLockedAt,
      archivedAt: players.archivedAt,
      position: players.position,
      programId: players.programId,
      eventProgramId: players.eventProgramId,
      programName: players.programName,
      auctionable: players.auctionable,
      playStyles: players.playStyles,
      traits: players.traits,
      availableImageKinds: players.availableImageKinds,
      nameColor: players.nameColor,
      ratingColor: players.ratingColor,
      positionColor: players.positionColor,
      addedAt: players.addedAt,
    })
    .from(players)
    .where(parts.length > 0 ? and(...parts) : undefined)
    .orderBy(
      ...(lockedOnly
        ? [sql`${players.vnLockedAt} desc nulls last`, desc(players.rating), asc(players.name)]
        : [
            desc(players.rating),
            sql`${players.addedAt} desc nulls last`,
            asc(players.name),
            asc(players.id),
          ]),
    )
    .limit(limit);

  return Response.json({ items: rows });
}
