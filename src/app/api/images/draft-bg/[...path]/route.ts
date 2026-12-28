import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FCMHUB_VN_ORIGIN } from "@/lib/draft/fcmhub-parser";
import {
  looksLikeImage,
  sniffImageContentType,
} from "@/lib/providers/renderz/image-policy";
import { fetchAllowlistedImage } from "@/lib/providers/renderz/image-proxy";

export const runtime = "nodejs";
export const maxDuration = 30;

const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp)$/i;

function draftBgCacheDir(): string {
  const root = process.env.VERCEL
    ? "/tmp/image-cache"
    : path.join(process.cwd(), "data", "image-cache");
  return path.join(root, "_draft-bg");
}

function cacheFilePath(segments: readonly string[]): string {
  const safeName = segments.join("__");
  return path.join(draftBgCacheDir(), safeName);
}

function readDiskCache(
  segments: readonly string[],
): { bytes: Uint8Array; contentType: string } | null {
  try {
    const filePath = cacheFilePath(segments);
    if (!existsSync(filePath)) return null;
    const bytes = new Uint8Array(readFileSync(filePath));
    if (!looksLikeImage(bytes)) return null;
    return {
      bytes,
      contentType: sniffImageContentType(null, bytes),
    };
  } catch {
    return null;
  }
}

function writeDiskCache(segments: readonly string[], bytes: Uint8Array): void {
  try {
    const filePath = cacheFilePath(segments);
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, bytes);
  } catch {
    // Ignore read-only filesystem errors in serverless runtimes.
  }
}

function validatePathSegments(raw: readonly string[]): string[] | null {
  if (raw.length < 2 || raw.length > 5) return null;
  if (raw[0] !== "media") return null;
  const cleaned: string[] = [];
  for (const segment of raw) {
    if (!SAFE_SEGMENT.test(segment) || segment.includes("..")) {
      return null;
    }
    cleaned.push(segment);
  }
  const last = cleaned[cleaned.length - 1]!;
  if (!IMAGE_EXTENSION.test(last)) {
    return null;
  }
  return cleaned;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: rawSegments } = await context.params;
  const segments = validatePathSegments(rawSegments ?? []);
  if (!segments) {
    return new Response("Invalid draft background path", { status: 400 });
  }

  const cached = readDiskCache(segments);
  if (cached) {
    return new Response(Buffer.from(cached.bytes), {
      status: 200,
      headers: {
        "Content-Type": cached.contentType,
        "Cache-Control":
          "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
      },
    });
  }

  const upstreamUrl = `${FCMHUB_VN_ORIGIN}/${segments.join("/")}`;
  try {
    const image = await fetchAllowlistedImage(upstreamUrl);
    writeDiskCache(segments, image.bytes);
    return new Response(Buffer.from(image.bytes), {
      status: 200,
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control":
          "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error(
      "draft background fetch failed",
      upstreamUrl,
      error instanceof Error ? error.message : error,
    );
    return new Response("Draft background unavailable", { status: 404 });
  }
}
