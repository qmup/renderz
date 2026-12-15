import { eq, inArray, or } from "drizzle-orm";
import { z, ZodError } from "zod";
import { getPostgresDb } from "@/db/postgres";
import { players } from "@/db/postgres-schema";
import { requireAdmin } from "@/lib/admin/auth";
import { revalidateCatalogAfterAdminWrite } from "@/lib/admin/revalidate";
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

    const rows = await db
      .select({
        id: players.id,
        name: players.name,
        rating: players.rating,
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
              vnLockedAt: now,
            })
            .where(eq(players.id, row.id));
        }
      }
    }

    // Sort highest OVR first and deduplicate by card name so twin cards don't repeat in preview
    rawPreview.sort(
      (a, b) =>
        b.from - a.from ||
        b.to - a.to ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
    const seenNames = new Set<string>();
    const sample: typeof rawPreview = [];
    for (const item of rawPreview) {
      const nameKey = item.name.trim().toLowerCase();
      if (seenNames.has(nameKey)) {
        continue;
      }
      seenNames.add(nameKey);
      sample.push(item);
      if (sample.length >= 20) {
        break;
      }
    }

    if (!body.dryRun && (updated > 0 || restored > 0)) {
      revalidateCatalogAfterAdminWrite();
    }

    return Response.json({
      ok: true,
      dryRun: body.dryRun,
      programIds,
      offset: body.offset,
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
