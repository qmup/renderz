import { and, eq, ne, or } from "drizzle-orm";
import { z, ZodError } from "zod";
import { getPostgresDb } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import {
  ensureVnProtectionAndAuditSchema,
  nextVnLockedAt,
} from "@/db/vn-lock-guard";
import { recordVnAuditLog } from "@/lib/admin/audit-log";
import { requireAdmin } from "@/lib/admin/auth";
import { revalidateCatalogAfterAdminWrite } from "@/lib/admin/revalidate";
import { getPlayerCatalog } from "@/lib/catalog/runtime";
import {
  computeTotalStats,
  mergeStatOverrides,
  normalizePlayStyles,
  normalizeTraits,
  statOverridesSchema,
} from "@/lib/catalog/vn-overrides";
import {
  PLAYER_ID_PATTERN,
  playerIdSchema,
  playerTraitSchema,
  playStyleSchema,
} from "@/lib/domain/player";

export const runtime = "nodejs";

const adminPatchSchema = z.object({
  rating: z.number().int().min(1).max(200).optional(),
  position: z.string().min(1).max(8).optional(),
  altPositions: z.array(z.string().min(1).max(8)).optional(),
  auctionable: z.boolean().optional(),
  programId: z.string().min(1).optional(),
  programName: z.string().min(1).optional(),
  stats: statOverridesSchema.optional(),
  playStyles: z.array(playStyleSchema).optional(),
  traits: z.array(playerTraitSchema).optional(),
  hidden: z.boolean().optional(),
  applyToPairId: z.string().regex(PLAYER_ID_PATTERN).nullable().optional(),
  unlock: z.boolean().optional(),
});

async function loadPlayerWithMeta(id: string) {
  const db = getPostgresDb();
  const catalog = getPlayerCatalog();
  const [player, metaRows] = await Promise.all([
    catalog.getById(id),
    db
      .select({
        vnBaseRating: players.vnBaseRating,
        vnLockedAt: players.vnLockedAt,
        archivedAt: players.archivedAt,
        eventProgramId: players.eventProgramId,
      })
      .from(players)
      .where(eq(players.id, id))
      .limit(1),
  ]);
  const meta = metaRows[0];
  if (!player || !meta) {
    return null;
  }

  const siblings =
    player.programId || meta.eventProgramId
      ? await db
          .select({
            id: players.id,
            name: players.name,
            rating: players.rating,
            position: players.position,
            auctionable: players.auctionable,
            vnLockedAt: players.vnLockedAt,
            archivedAt: players.archivedAt,
          })
          .from(players)
          .where(
            and(
              eq(players.name, player.name),
              ne(players.id, player.id),
              or(
                player.programId ? eq(players.programId, player.programId) : undefined,
                meta.eventProgramId
                  ? eq(players.eventProgramId, meta.eventProgramId)
                  : undefined,
              ),
            ),
          )
          .limit(6)
      : [];

  return {
    player,
    vnMeta: {
      vnBaseRating: meta.vnBaseRating,
      vnLockedAt: meta.vnLockedAt,
      archivedAt: meta.archivedAt,
      eventProgramId: meta.eventProgramId,
    },
    siblings,
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }
  try {
    const { id } = await context.params;
    const playerId = playerIdSchema.parse(id);
    const data = await loadPlayerWithMeta(playerId);
    if (!data) {
      return Response.json({ error: "Không tìm thấy cầu thủ." }, { status: 404 });
    }
    return Response.json(data);
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: "ID cầu thủ không hợp lệ." }, { status: 400 });
    }
    return Response.json({ error: "Lỗi máy chủ." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }
  try {
    const { id } = await context.params;
    const playerId = playerIdSchema.parse(id);
    const body = adminPatchSchema.parse(await request.json());
    const db = getPostgresDb();
    await ensureVnProtectionAndAuditSchema(db);
    const now = Date.now();

    const targetIds: string[] = [playerId];
    if (body.applyToPairId && body.applyToPairId !== playerId) {
      targetIds.push(body.applyToPairId);
    }

    for (const targetId of targetIds) {
      const isSibling = targetId !== playerId;
      const rows = await db
        .select({
          id: players.id,
          name: players.name,
          rating: players.rating,
          programId: players.programId,
          eventProgramId: players.eventProgramId,
          vnBaseRating: players.vnBaseRating,
          vnLockedAt: players.vnLockedAt,
          archivedAt: players.archivedAt,
          stats: players.stats,
          totalStats: players.totalStats,
        })
        .from(players)
        .where(eq(players.id, targetId))
        .limit(1);
      const row = rows[0];
      if (!row) {
        if (!isSibling) {
          return Response.json({ error: "Không tìm thấy cầu thủ." }, { status: 404 });
        }
        continue;
      }

      if (body.unlock) {
        const restoredRating = row.vnBaseRating ?? row.rating;
        await db
          .update(players)
          .set({
            rating: restoredRating,
            vnBaseRating: null,
            vnLockedAt: null,
            archivedAt: null,
          })
          .where(eq(players.id, targetId));
        await recordVnAuditLog(db, {
          action: "player_unlock",
          source: "admin_ui",
          summary: `Mở khóa ${row.name} (#${row.id}): OVR ${row.rating} → ${restoredRating}`,
          programIds: [row.eventProgramId ?? row.programId].filter(
            (value): value is string => Boolean(value),
          ),
          affectedCount: 1,
          playerId: row.id,
          playerName: row.name,
          previousRating: row.rating,
          newRating: restoredRating,
          details: { isSibling },
          createdAt: now,
        });
        continue;
      }

      const patch: Partial<typeof players.$inferInsert> = {
        vnLockedAt: nextVnLockedAt(row.vnLockedAt, now),
      };
      const changedFields: string[] = [];

      if (body.rating !== undefined) {
        patch.rating = body.rating;
        patch.vnBaseRating = row.vnBaseRating ?? row.rating;
        if (body.rating !== row.rating) {
          changedFields.push(`OVR ${row.rating}→${body.rating}`);
        }
      }
      if (body.position !== undefined) {
        patch.position = body.position.trim().toUpperCase();
        changedFields.push(`POS=${patch.position}`);
      }
      if (body.altPositions !== undefined) {
        patch.altPositions = body.altPositions.map((pos) => pos.trim().toUpperCase());
        changedFields.push("altPositions");
      }
      if (!isSibling && body.auctionable !== undefined) {
        patch.auctionable = body.auctionable;
        changedFields.push(`auctionable=${body.auctionable}`);
      }
      if (body.programId !== undefined) {
        patch.programId = body.programId;
        changedFields.push(`programId=${body.programId}`);
      }
      if (body.programName !== undefined) {
        patch.programName = body.programName;
        changedFields.push(`programName=${body.programName}`);
      }
      if (body.stats !== undefined && Object.keys(body.stats).length > 0) {
        const merged = mergeStatOverrides(row.stats ?? [], body.stats);
        patch.stats = merged;
        patch.totalStats = computeTotalStats(merged) ?? row.totalStats ?? null;
        changedFields.push(`stats(${Object.keys(body.stats).length})`);
      }
      if (body.playStyles !== undefined) {
        patch.playStyles = normalizePlayStyles(body.playStyles);
        changedFields.push(`playStyles(${patch.playStyles.length})`);
      }
      if (body.traits !== undefined) {
        patch.traits = normalizeTraits(body.traits);
        changedFields.push(`traits(${patch.traits.length})`);
      }
      if (body.hidden === true) {
        patch.archivedAt = row.archivedAt ?? now;
        changedFields.push("ẩn thẻ");
      } else if (body.hidden === false) {
        patch.archivedAt = null;
        changedFields.push("hiện thẻ");
      }

      await db.update(players).set(patch).where(eq(players.id, targetId));
      const newRating = patch.rating ?? row.rating;
      await recordVnAuditLog(db, {
        action: "player_patch",
        source: "admin_ui",
        summary: `Sửa ${row.name} (#${row.id}): ${changedFields.join(", ") || "khóa VN"}`,
        programIds: [patch.programId ?? row.eventProgramId ?? row.programId].filter(
          (value): value is string => Boolean(value),
        ),
        affectedCount: 1,
        playerId: row.id,
        playerName: row.name,
        previousRating: row.rating,
        newRating,
        details: { changedFields, isSibling },
        createdAt: now,
      });
    }

    revalidateCatalogAfterAdminWrite(targetIds);
    const updated = await loadPlayerWithMeta(playerId);
    return Response.json({
      ok: true,
      updatedIds: targetIds,
      ...updated,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: "Dữ liệu gửi lên không hợp lệ.", details: error.issues },
        { status: 400 },
      );
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Lỗi máy chủ." },
      { status: 500 },
    );
  }
}
