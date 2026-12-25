/**
 * Shared decoder for React Router v7 turbo-stream `loaderData` embedded in
 * `vn.fcmhub.com` SSR HTML pages (`streamController.enqueue("...")`).
 */

function decodeTurboStreamValue(
  pool: readonly unknown[],
  index: number,
  visiting: Set<number>,
): unknown {
  if (index === -5) return undefined;
  if (index === -7) return null;
  if (index < 0 || index >= pool.length) return undefined;
  if (visiting.has(index)) return undefined;

  const raw = pool[index];
  if (raw === null || typeof raw !== "object") {
    return raw;
  }

  visiting.add(index);
  try {
    if (Array.isArray(raw)) {
      if (raw.length === 2 && raw[0] === "D" && typeof raw[1] === "number") {
        return new Date(raw[1]).toISOString();
      }
      return raw.map((item) =>
        typeof item === "number"
          ? decodeTurboStreamValue(pool, item, visiting)
          : item,
      );
    }

    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      let resolvedKey = key;
      if (key.startsWith("_")) {
        const keyIndex = Number(key.slice(1));
        if (
          Number.isInteger(keyIndex) &&
          keyIndex >= 0 &&
          keyIndex < pool.length
        ) {
          resolvedKey = String(pool[keyIndex]);
        }
      }
      result[resolvedKey] =
        typeof value === "number"
          ? decodeTurboStreamValue(pool, value, visiting)
          : value;
    }
    return result;
  } finally {
    visiting.delete(index);
  }
}

export function extractFcmhubLoaderData(
  html: string,
): Record<string, unknown> | null {
  const enqueuePattern =
    /streamController\.enqueue\(("(?:\\.|[^"\\])*")\)/g;
  let match: RegExpExecArray | null;

  while ((match = enqueuePattern.exec(html)) !== null) {
    const encodedLiteral = match[1];
    if (!encodedLiteral) continue;

    let streamText: unknown;
    try {
      streamText = JSON.parse(encodedLiteral);
    } catch {
      continue;
    }
    if (typeof streamText !== "string") continue;

    for (const line of streamText.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("[")) continue;

      let pool: unknown;
      try {
        pool = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (!Array.isArray(pool) || pool.length === 0) continue;

      const root = decodeTurboStreamValue(pool, 0, new Set());
      if (
        root &&
        typeof root === "object" &&
        !Array.isArray(root) &&
        "loaderData" in root
      ) {
        const loaderData = (root as { loaderData?: unknown }).loaderData;
        if (
          loaderData &&
          typeof loaderData === "object" &&
          !Array.isArray(loaderData)
        ) {
          return loaderData as Record<string, unknown>;
        }
      }
    }
  }

  return null;
}
