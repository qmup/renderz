import { getPostgresDb } from "@/db/postgres";
import type { PlayerCatalog } from "@/lib/catalog/repository";
import {
  idleCatalogUpdateStatus,
  type CatalogUpdateStatus,
} from "@/lib/catalog/update-status";
import { syncDraftsFromFcmhub } from "@/lib/draft/sync";
import { FcmhubClient } from "@/lib/providers/fcmhub/client";
import {
  loadManuallyEditedPlayerIds,
  upsertFcmhubCardBatch,
  type SkillTreeTemplates,
} from "@/lib/providers/fcmhub/sync-players";

const LOCAL_FCMHUB_LATEST_PAGES = 4;

const globalForUpdate = globalThis as typeof globalThis & {
  __catalogUpdate?: {
    status: CatalogUpdateStatus;
    running: Promise<void> | null;
  };
};

function store() {
  if (!globalForUpdate.__catalogUpdate) {
    globalForUpdate.__catalogUpdate = {
      status: { ...idleCatalogUpdateStatus },
      running: null,
    };
  }
  return globalForUpdate.__catalogUpdate;
}

export function getCatalogUpdateStatus(): CatalogUpdateStatus {
  return { ...store().status };
}

function patch(partial: Partial<CatalogUpdateStatus>): void {
  const current = store();
  current.status = { ...current.status, ...partial };
}

async function runCatalogUpdate(
  catalog: PlayerCatalog,
  now = Date.now(),
): Promise<CatalogUpdateStatus> {
  patch({
    ...idleCatalogUpdateStatus,
    running: true,
    phase: "syncing",
    message: "Checking FCMHub VN for new players and drafts",
    error: undefined,
  });

  const db = getPostgresDb();
  const fcmhub = new FcmhubClient();
  const manuallyEditedIds = await loadManuallyEditedPlayerIds(db);
  const skillTreeTemplates: SkillTreeTemplates = new Map();

  let discovered = 0;
  let succeeded = 0;
  let processed = 0;

  for (let page = 1; page <= LOCAL_FCMHUB_LATEST_PAGES; page += 1) {
    const parsed = await fcmhub.listLatestPlayersPage(page, now);
    if (parsed.cards.length === 0) break;

    const batch = await upsertFcmhubCardBatch(db, catalog, parsed.cards, {
      manuallyEditedIds,
      skillTreeTemplates,
    });
    discovered += batch.inserted;
    succeeded += batch.inserted + batch.updated;
    processed += parsed.cards.length;
    patch({
      discovered,
      processed,
      succeeded,
      total: processed,
      remaining: 0,
      phase: "ingesting",
      message:
        succeeded > 0 ? `Synced ${succeeded} player${succeeded === 1 ? "" : "s"}` : "Checking…",
    });

    if (batch.inserted + batch.updated === 0) {
      break;
    }
  }

  await syncDraftsFromFcmhub({ force: false }).catch(() => undefined);

  patch({
    running: false,
    remaining: 0,
    phase: "done",
    message:
      discovered > 0
        ? `Added ${discovered} new player${discovered === 1 ? "" : "s"}`
        : succeeded > 0
          ? `Updated ${succeeded} player${succeeded === 1 ? "" : "s"}`
          : "No new players",
  });
  return getCatalogUpdateStatus();
}

export function startCatalogUpdate(catalog: PlayerCatalog): boolean {
  const current = store();
  if (current.status.running || current.running) {
    return false;
  }
  patch({
    ...idleCatalogUpdateStatus,
    running: true,
    phase: "syncing",
    message: "Starting catalog update",
  });
  current.running = runCatalogUpdate(catalog)
    .then(() => undefined)
    .catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      patch({
        running: false,
        phase: "error",
        error: message,
        message: "Catalog update failed",
      });
    })
    .finally(() => {
      store().running = null;
    });
  return true;
}

export function waitForCatalogUpdate(): Promise<void> {
  return store().running ?? Promise.resolve();
}
