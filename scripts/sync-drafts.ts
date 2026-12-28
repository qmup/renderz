import { isPostgresConfigured } from "../src/db/database-config";
import { listVisibleDrafts } from "../src/lib/draft/catalog";
import {
  readStoredDraftConfigs,
  syncDraftsFromFcmhub,
} from "../src/lib/draft/sync";

async function main() {
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is not configured. Check .env.local.");
  }
  const result = await syncDraftsFromFcmhub({
    force: true,
    ignoreCooldown: true,
  });
  console.log("FCMHub VN drafts sync:", {
    synced: result.synced,
    totalUpstream: result.totalUpstream,
    liveCount: result.liveCount,
    upcomingCount: result.upcomingCount,
    endedCount: result.endedCount,
    added: result.added,
    updated: result.updated,
    removedUpcoming: result.removedUpcoming,
    referencedPlayers: result.activeAndUpcomingPlayerIds.length,
    error: result.error,
  });
  if (result.error) {
    process.exitCode = 1;
    return;
  }
  const stored = await readStoredDraftConfigs();
  const nowMs = Date.now();
  const visible = listVisibleDrafts(stored, nowMs);
  console.log(
    `Stored drafts: total=${stored.length}, visible(active+upcoming)=${visible.length}`,
  );
  for (const draft of visible) {
    const state = Date.parse(draft.startsAt) > nowMs ? "upcoming" : "active";
    console.log(
      `  [${state}] ${draft.slug} (${draft.programId}) — ${draft.titleVi} | ${draft.startsAt} -> ${draft.endsAt} | poolA=${draft.poolA.length} | bg=${draft.backgroundUrl ? "yes" : "no"}`,
    );
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
