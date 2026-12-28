/**
 * Repair cards whose numeric ID was reused by EA for a different player between
 * FC Mobile Global (RenderZ) and FC Mobile VN (FCMHub):
 *   - force re-upload card/background/flag/club/league art to R2 (replace),
 *   - drop RenderZ-only enrichments inherited from the old player
 *     (skills, skill-* icons, loop-f* sprite, relatedCardIds pointing at the old player),
 *   - optionally attach a correct loop sprite copied from a sibling card.
 *
 *   npx tsx --env-file=.env.local scripts/fix-id-collision-art.ts [--dry-run]
 */
import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { getPostgresDb } from "../src/db/postgres";
import { playerAssets, players } from "../src/db/postgres-schema";
import { planCatalogUploads } from "../src/lib/catalog/object-keys";
import {
  catalogBucket,
  createS3Client,
  uploadCatalogObjects,
} from "../src/lib/catalog/s3-uploads";
import { isPlayerCardImageKind, isPlayerLoopImageKind } from "../src/lib/domain/player";

type Fix = {
  id: string;
  /** Copy the loop-f* asset from this sibling card (same program, same player tier). */
  loopFrom?: string;
  /** Keep relatedCardIds (they already point at the right player). */
  keepRelated?: boolean;
};

const FIXES: Fix[] = [
  { id: "24053801", loopFrom: "24050935", keepRelated: true }, // Messi ANN27 (was Haaland BD27)
  { id: "24053802", loopFrom: "24050805", keepRelated: true }, // Mbappé ANN27 (was Haaland BD27)
  { id: "30920631", keepRelated: true }, // Rooney NUMERO26 (was Zidane)
  { id: "30920632", keepRelated: true }, // Rooney NUMERO26 (was Zidane)
  { id: "30922853" }, // Hazard BD27 (was Pirès)
  { id: "30922857" }, // van Persie BD27 (was Best)
];

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const db = getPostgresDb();
  const ids = FIXES.map((f) => f.id);

  for (const fix of FIXES) {
    const [row] = await db
      .select({ name: players.name, kinds: players.availableImageKinds })
      .from(players)
      .where(eq(players.id, fix.id));
    if (!row) {
      console.warn(`missing ${fix.id}`);
      continue;
    }

    let loopAsset: { kind: string; upstreamUrl: string } | undefined;
    if (fix.loopFrom) {
      const [src] = await db
        .select({ kind: playerAssets.kind, upstreamUrl: playerAssets.upstreamUrl })
        .from(playerAssets)
        .where(and(eq(playerAssets.playerId, fix.loopFrom), like(playerAssets.kind, "loop-%")));
      loopAsset = src;
    }

    const kinds = row.kinds.filter((k) => !isPlayerLoopImageKind(k));
    if (loopAsset) kinds.push(loopAsset.kind as (typeof kinds)[number]);

    console.log(
      `${fix.id} ${row.name}: drop skills/skill-*/loop${fix.keepRelated ? "" : "/related"}${loopAsset ? ` + loop from ${fix.loopFrom}` : ""}`,
    );
    if (dryRun) continue;

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.allow_vn_locked_write', 'on', true)`);
      await tx.execute(sql`SELECT set_config('app.skip_vn_program_rule', 'on', true)`);
      await tx
        .update(players)
        .set({
          skills: [],
          availableImageKinds: kinds,
          ...(fix.keepRelated ? {} : { relatedCardIds: [] }),
          fetchedAt: Date.now(),
        })
        .where(eq(players.id, fix.id));
      await tx
        .delete(playerAssets)
        .where(
          and(
            eq(playerAssets.playerId, fix.id),
            or(like(playerAssets.kind, "loop-%"), like(playerAssets.kind, "skill-%")),
          ),
        );
      if (loopAsset) {
        await tx.insert(playerAssets).values({
          playerId: fix.id,
          kind: loopAsset.kind as typeof playerAssets.$inferInsert.kind,
          upstreamUrl: loopAsset.upstreamUrl,
          fetchedAt: Date.now(),
        });
      }
    });
  }

  // Force overwrite per-player art on R2.
  const assetRows = await db
    .select({
      playerId: playerAssets.playerId,
      kind: playerAssets.kind,
      upstreamUrl: playerAssets.upstreamUrl,
      fetchedAt: playerAssets.fetchedAt,
    })
    .from(playerAssets)
    .where(inArray(playerAssets.playerId, ids));
  const jobs = planCatalogUploads(
    assetRows
      .filter((r) => isPlayerCardImageKind(r.kind))
      .map((r) => ({ ...r, required: true, replace: true })),
  );
  console.log(`R2 replace jobs=${jobs.length}`);
  if (dryRun) {
    for (const job of jobs) console.log(`  ${job.key} <- ${job.upstreamUrl}`);
    process.exit(0);
  }
  const result = await uploadCatalogObjects(createS3Client(), catalogBucket(), jobs);
  console.log(JSON.stringify(result));
  process.exit(result.requiredFailed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
