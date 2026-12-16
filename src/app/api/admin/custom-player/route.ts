import { CopyObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { ZodError } from "zod";
import { getPostgresDb } from "@/db/postgres";
import { ensureVnProtectionAndAuditSchema } from "@/db/vn-lock-guard";
import { recordVnAuditLog } from "@/lib/admin/audit-log";
import { requireAdmin } from "@/lib/admin/auth";
import { revalidateCatalogAfterAdminWrite } from "@/lib/admin/revalidate";
import { getPlayerCatalog } from "@/lib/catalog/runtime";
import {
  CATALOG_OBJECT_CACHE_CONTROL,
  catalogBucket,
  createS3Client,
  objectExists,
} from "@/lib/catalog/s3-uploads";
import {
  buildCustomVnPlayer,
  customPlayerEntrySchema,
} from "@/lib/catalog/vn-overrides";
import type { AvailableImageKind } from "@/lib/domain/player";
import { playerArtPublicDir, playerArtPublicFileName } from "@/lib/images";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/webp", "image/jpeg", "image/avif"]);
const LAYER_KINDS = ["background", "card", "flag", "club", "league"] as const;

function r2Key(playerId: string, kind: string): string {
  return `player-art/${playerArtPublicDir(playerId)}/${playerArtPublicFileName(kind)}`;
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const form = await request.formData();
    const rawPayload = form.get("payload");
    if (typeof rawPayload !== "string") {
      return Response.json({ error: "Thiếu dữ liệu payload JSON." }, { status: 400 });
    }
    const entry = customPlayerEntrySchema.parse(JSON.parse(rawPayload));
    const compositeBlob = form.get("compositeFile");

    const catalog = getPlayerCatalog();
    const base = entry.cloneFromId ? await catalog.getById(entry.cloneFromId) : null;
    if (entry.cloneFromId && !base) {
      return Response.json(
        { error: `Không tìm thấy thẻ gốc cloneFromId "${entry.cloneFromId}".` },
        { status: 404 },
      );
    }

    const artSourceId = entry.images?.cloneArtFromId ?? entry.cloneFromId;
    const hasCompositeUpload =
      compositeBlob instanceof File && compositeBlob.size > 0;

    if (hasCompositeUpload) {
      if (compositeBlob.size > MAX_UPLOAD_BYTES) {
        return Response.json(
          { error: "Ảnh thẻ vượt quá giới hạn 5MB." },
          { status: 400 },
        );
      }
      if (compositeBlob.type && !ALLOWED_MIME.has(compositeBlob.type)) {
        return Response.json(
          { error: "Chỉ hỗ trợ ảnh PNG, WebP, JPG hoặc AVIF." },
          { status: 400 },
        );
      }
    }

    const uploadedKinds = new Set<AvailableImageKind>();
    const existing = await catalog.getById(entry.id);
    if (existing) {
      for (const kind of existing.availableImageKinds) {
        uploadedKinds.add(kind);
      }
    }

    const shouldTouchR2 = hasCompositeUpload || Boolean(artSourceId);
    if (shouldTouchR2) {
      const s3 = createS3Client();
      const bucket = catalogBucket();

      if (hasCompositeUpload) {
        const bytes = new Uint8Array(await compositeBlob.arrayBuffer());
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: r2Key(entry.id, "composite"),
            Body: bytes,
            ContentType: compositeBlob.type || "image/png",
            CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
          }),
        );
        uploadedKinds.add("composite");
      }

      if (artSourceId) {
        const kindsToCopy = hasCompositeUpload
          ? (["flag", "club"] as const)
          : LAYER_KINDS;
        for (const kind of kindsToCopy) {
          const srcKey = r2Key(artSourceId, kind);
          if (!(await objectExists(s3, bucket, srcKey))) {
            continue;
          }
          const copySource = `${bucket}/${srcKey
            .split("/")
            .map((segment) => encodeURIComponent(segment))
            .join("/")}`;
          await s3.send(
            new CopyObjectCommand({
              Bucket: bucket,
              CopySource: copySource,
              Key: r2Key(entry.id, kind),
              CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
              MetadataDirective: "COPY",
            }),
          );
          uploadedKinds.add(kind);
        }
      }
    }

    const now = Date.now();
    const db = getPostgresDb();
    await ensureVnProtectionAndAuditSchema(db);
    const customPlayer = buildCustomVnPlayer(entry, base, [...uploadedKinds], now);
    await catalog.upsertPlayer(customPlayer, [], {
      allowLockedOverwrite: true,
      vnLockedAt: now,
      archivedAt: null,
    });

    await recordVnAuditLog(db, {
      action: "custom_player",
      source: "admin_ui",
      summary: `${existing ? "Cập nhật" : "Tạo mới"} thẻ VN ${customPlayer.name} (#${customPlayer.id}, OVR ${customPlayer.rating})`,
      programIds: customPlayer.programId ? [customPlayer.programId] : [],
      affectedCount: 1,
      playerId: customPlayer.id,
      playerName: customPlayer.name,
      previousRating: existing?.rating ?? null,
      newRating: customPlayer.rating,
      details: {
        cloneFromId: entry.cloneFromId ?? null,
        position: customPlayer.position ?? null,
      },
      createdAt: now,
    });

    revalidateCatalogAfterAdminWrite([customPlayer.id]);

    return Response.json({
      ok: true,
      player: customPlayer,
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        { error: "Dữ liệu thẻ mới không hợp lệ.", details: error.issues },
        { status: 400 },
      );
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Lỗi máy chủ." },
      { status: 500 },
    );
  }
}
