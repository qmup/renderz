import { eq, inArray, or } from "drizzle-orm";
import { z, ZodError } from "zod";
import { getPostgresDb } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import {
  ensureVnProtectionAndAuditSchema,
  nextVnLockedAt,
} from "@/db/vn-lock-guard";
import { recordVnAuditLog } from "@/lib/admin/audit-log";
import { requireAdmin } from "@/lib/admin/auth";
import { upsertProgramOvrRules } from "@/lib/admin/program-ovr-rules";
import { revalidateCatalogAfterAdminWrite } from "@/lib/admin/revalidate";
import { backfillMissingEventProgramIds } from "@/lib/catalog/event-program-resolver";
import { resolveTargetVnRating } from "@/lib/catalog/vn-overrides";

export const runtime = "nodejs";

const programOffsetSchema = z
  .object({
    programId: z.string().min(1).optional(),
    programIds: z.array(z.string().min(1)).optional(),
    offset: z.number().int().min(-20).max(20),
    dryRun: z.boolean().default(false),
  })
  .refine(
    (data) =>
      Boolean(data.programId) ||
      (Array.isArray(data.programIds) && data.programIds.length > 0),
    { message: "Cần chọn ít nhất 1 sự kiện." },
  );

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }
  try {
    const body = programOffsetSchema.parse(await request.json());
    const programIds = [
      ...new Set([
        ...(body.programIds ?? []),
        ...(body.programId ? [body.programId] : []),
      ]),
    ];

    const db = getPostgresDb();
    const now = Date.now();
    await backfillMissingEventProgramIds(db, programIds);
    if (!body.dryRun) {
      await ensureVnProtectionAndAuditSchema(db);
      await upsertProgramOvrRules(db, programIds, body.offset, now);
    }

    const rows = await db
      .select({
        id: players.id,
        name: players.name,
        cardName: players.cardName,
        rating: players.rating,
        position: players.position,
        auctionable: players.auctionable,
        availableImageKinds: players.availableImageKinds,
        nameColor: players.nameColor,
        ratingColor: players.ratingColor,
        positionColor: players.positionColor,
        playStyles: players.playStyles,
        vnBaseRating: players.vnBaseRating,
        vnLockedAt: players.vnLockedAt,
        programId: players.programId,
        eventProgramId: players.eventProgramId,
      })
      .from(players)
      .where(
        or(
          inArray(players.programId, programIds),
          inArray(players.eventProgramId, programIds),
        ),
      );

    const offsetsMap: Record<string, number> = {};
    for (const pid of programIds) {
      offsetsMap[pid] = body.offset;
    }

    let updated = 0;
    let restored = 0;
    const rawPreview: Array<{
      id: string;
      name: string;
      cardName?: string;
      position?: string;
      auctionable?: boolean;
      availableImageKinds: typeof rows[number]["availableImageKinds"];
      nameColor?: string;
      ratingColor?: string;
      positionColor?: string;
      playStyles: typeof rows[number]["playStyles"];
      programId: string;
      from: number;
      to: number;
    }> = [];

    for (const row of rows) {
      const matchedProgram =
        (row.eventProgramId && offsetsMap[row.eventProgramId] !== undefined
          ? row.eventProgramId
          : undefined) ??
        (row.programId && offsetsMap[row.programId] !== undefined
          ? row.programId
          : undefined);
      if (!matchedProgram) {
        continue;
      }

      if (body.offset === 0) {
        if (row.vnBaseRating !== null || row.vnLockedAt !== null) {
          const targetRating = row.vnBaseRating ?? row.rating;
          restored += 1;
          rawPreview.push({
            id: row.id,
            name: row.name,
            cardName: row.cardName ?? undefined,
            position: row.position ?? undefined,
            auctionable: row.auctionable ?? undefined,
            availableImageKinds: row.availableImageKinds ?? [],
            nameColor: row.nameColor ?? undefined,
            ratingColor: row.ratingColor ?? undefined,
            positionColor: row.positionColor ?? undefined,
            playStyles: row.playStyles ?? [],
            programId: matchedProgram,
            from: row.rating,
            to: targetRating,
          });
          if (!body.dryRun) {
            await db
              .update(players)
              .set({
                rating: targetRating,
                vnBaseRating: null,
                vnLockedAt: null,
              })
              .where(eq(players.id, row.id));
          }
        }
        continue;
      }

      const resolved = resolveTargetVnRating({
        currentRating: row.rating,
        vnBaseRating: row.vnBaseRating,
        programId: row.programId,
        eventProgramId: row.eventProgramId,
        programOvrOffsets: offsetsMap,
      });

      if (
        row.rating !== resolved.rating ||
        row.vnBaseRating !== resolved.vnBaseRating ||
        row.vnLockedAt === null
      ) {
        updated += 1;
        rawPreview.push({
          id: row.id,
          name: row.name,
          cardName: row.cardName ?? undefined,
          position: row.position ?? undefined,
          auctionable: row.auctionable ?? undefined,
          availableImageKinds: row.availableImageKinds ?? [],
          nameColor: row.nameColor ?? undefined,
          ratingColor: row.ratingColor ?? undefined,
          positionColor: row.positionColor ?? undefined,
          playStyles: row.playStyles ?? [],
          programId: matchedProgram,
          from: row.rating,
          to: resolved.rating,
        });
        if (!body.dryRun) {
          await db
            .update(players)
            .set({
              rating: resolved.rating,
              vnBaseRating: resolved.vnBaseRating,
              vnLockedAt: nextVnLockedAt(row.vnLockedAt, now),
            })
            .where(eq(players.id, row.id));
        }
      }
    }

    // Sort highest OVR first (prefer cards with art & tradeable copies) and
    // pick up to 6 representative unique-name cards (covering selected programs first).
    rawPreview.sort(
      (a, b) =>
        Math.max(b.from, b.to) - Math.max(a.from, a.to) ||
        b.from - a.from ||
        b.to - a.to ||
        Number(b.availableImageKinds.length > 0) -
          Number(a.availableImageKinds.length > 0) ||
        Number(b.auctionable === true) - Number(a.auctionable === true) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
    const MAX_PREVIEW_CARDS = 6;
    const seenNames = new Set<string>();
    const sample: typeof rawPreview = [];
    if (programIds.length > 1) {
      const coveredPrograms = new Set<string>();
      for (const item of rawPreview) {
        if (coveredPrograms.has(item.programId)) continue;
        const nameKey = item.name.trim().toLowerCase();
        if (seenNames.has(nameKey)) continue;
        coveredPrograms.add(item.programId);
        seenNames.add(nameKey);
        sample.push(item);
        if (sample.length >= MAX_PREVIEW_CARDS) break;
      }
    }
    for (const item of rawPreview) {
      if (sample.length >= MAX_PREVIEW_CARDS) break;
      const nameKey = item.name.trim().toLowerCase();
      if (seenNames.has(nameKey)) {
        continue;
      }
      seenNames.add(nameKey);
      sample.push(item);
    }
    sample.sort(
      (a, b) =>
        Math.max(b.from, b.to) - Math.max(a.from, a.to) ||
        b.from - a.from ||
        a.name.localeCompare(b.name),
    );

    if (!body.dryRun && (updated > 0 || restored > 0)) {
      const affectedCount = body.offset === 0 ? restored : updated;
      const offsetLabel =
        body.offset === 0
          ? "reset về OVR gốc (0)"
          : `offset ${body.offset > 0 ? `+${body.offset}` : body.offset}`;
      await recordVnAuditLog(db, {
        action: body.offset === 0 ? "program_restore" : "program_offset",
        source: "admin_ui",
        summary: `${programIds.join(", ")}: ${offsetLabel} (${affectedCount} thẻ)`,
        programIds,
        ovrOffset: body.offset,
        affectedCount,
        details: {
          totalInProgram: rows.length,
          updated,
          restored,
          sample: sample.map((item) => ({
            id: item.id,
            name: item.name,
            programId: item.programId,
            from: item.from,
            to: item.to,
          })),
        },
        createdAt: now,
      });
      revalidateCatalogAfterAdminWrite();
    }

    return Response.json({
      ok: true,
      dryRun: body.dryRun,
      programIds,
      offset: body.offset,
      autoSyncRule: body.offset === 0 ? null : body.offset,
      totalInProgram: rows.length,
      updated,
      restored,
      sample,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: "Tham số không hợp lệ.", details: error.issues },
        { status: 400 },
      );
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Lỗi máy chủ." },
      { status: 500 },
    );
  }
}
