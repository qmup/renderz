import { revalidatePath, revalidateTag } from "next/cache";
import { clearPlayerListCache } from "@/lib/catalog/postgres-repository";
import { clearPositionRankingsCache } from "@/lib/ranking/catalog-rankings";

/** Clear in-process listing & ranking caches and invalidate Next.js Data Cache / ISR routes. */
export function revalidateCatalogAfterAdminWrite(playerIds: readonly string[] = []): void {
  clearPlayerListCache();
  clearPositionRankingsCache();
  try {
    revalidateTag("player-list", { expire: 0 });
    revalidatePath("/players");
    revalidatePath("/best");
    for (const id of playerIds) {
      revalidatePath(`/players/${id}`);
    }
  } catch {
    // Safe fallback outside Next.js request context (e.g. unit tests)
  }
}
