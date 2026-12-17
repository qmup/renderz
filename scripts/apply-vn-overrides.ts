/**
 * Apply FC Mobile VN (Garena) overrides, soft-archives, and custom VN-only
 * players to Postgres and Cloudflare R2.
 *
 * Defaults to DRY RUN (no DB or R2 mutations). Pass `--apply` to execute.
 *
 * Examples:
 *   npm run vn:apply -- --file=data/vn-overrides.example.json5 --dry-run
 *   npm run vn:apply -- --file=data/vn-overrides.json5 --apply
 *   npm run vn:apply -- --file=data/vn-overrides.json5 --apply --skip-r2
 */
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import {
  CopyObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { eq, inArray, or } from "drizzle-orm";
import { isPostgresConfigured } from "../src/db/database-config";
import { ensurePlayerColorColumns } from "../src/db/player-columns";
import { ensurePlayerListIndexes } from "../src/db/player-list-indexes";
import { getPostgresDb } from "../src/db/postgres";
import { players } from "../src/db/postgres-schema";
import {
  ensureVnProtectionAndAuditSchema,
  nextVnLockedAt,
} from "../src/db/vn-lock-guard";
import { recordVnAuditLog } from "../src/lib/admin/audit-log";
import { upsertProgramOvrRules } from "../src/lib/admin/program-ovr-rules";
import { clearPlayerListCache } from "../src/lib/catalog/postgres-repository";
import { getPlayerCatalog } from "../src/lib/catalog/runtime";
import {
  CATALOG_OBJECT_CACHE_CONTROL,
  catalogBucket,
  createS3Client,
  objectExists,
} from "../src/lib/catalog/s3-uploads";
import {
  buildCustomVnPlayer,
  computeTotalStats,
  expandPlayerOverrides,
  mergeStatOverrides,
  normalizePlayStyles,
  normalizeTraits,
  parseVnOverridesConfig,
  resolveTargetVnRating,
  type CustomPlayerEntry,
  type PlayerOverrideEntry,
} from "../src/lib/catalog/vn-overrides";
import type { AvailableImageKind, Player } from "../src/lib/domain/player";
import { playerArtPublicDir, playerArtPublicFileName } from "../src/lib/images";

const LAYER_IMAGE_KINDS = [
  "background",
  "card",
  "flag",
  "club",
  "league",
] as const;
type LayerImageKind = (typeof LAYER_IMAGE_KINDS)[number];
type CustomArtKind = LayerImageKind | "composite";

type R2ArtAction =
  | {
      kind: CustomArtKind;
      op: "upload";
      localPath: string;
      destKey: string;
    }
  | {
      kind: CustomArtKind;
      op: "copy";
      srcKey: string;
      destKey: string;
    };

type CliOptions = {
  file?: string;
  apply: boolean;
  skipR2: boolean;
};

function parseCliArgs(
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): CliOptions {
  let file = env.npm_config_file?.trim() || undefined;
  let apply = env.npm_config_apply === "true";
  let skipR2 = env.npm_config_skip_r2 === "true";
  if (env.npm_config_dry_run === "true") {
    apply = false;
  }
  for (const arg of argv) {
    if (arg === "--apply") {
      apply = true;
    } else if (arg === "--dry-run") {
      apply = false;
    } else if (arg === "--skip-r2") {
      skipR2 = true;
    } else if (arg.startsWith("--file=")) {
      file = arg.slice("--file=".length).trim();
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: npm run vn:apply -- [--file=data/vn-overrides.json5] [--dry-run | --apply] [--skip-r2]",
          "",
          "  --file=<path>  Path to JSON5/JSON override file (defaults to data/vn-overrides.json5)",
          "  --dry-run      Preview changes without mutating Postgres or R2 (default)",
          "  --apply        Write changes to Postgres and upload/copy card art to R2",
          "  --skip-r2      Skip Cloudflare R2 uploads/copies (DB metadata only)",
        ].join("\n"),
      );
      process.exit(0);
    } else if (!arg.startsWith("-") && !file) {
      file = arg.trim();
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return { file, apply, skipR2 };
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveConfigPath(explicit?: string): Promise<string> {
  if (explicit) {
    const abs = path.resolve(process.cwd(), explicit);
    if (!(await fileExists(abs))) {
      throw new Error(`Override config file not found: ${abs}`);
    }
    return abs;
  }
  const candidates = [
    path.resolve(process.cwd(), "data/vn-overrides.json5"),
    path.resolve(process.cwd(), "data/vn-overrides.json"),
  ];
  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    "No override file found. Create data/vn-overrides.json5 (copy from data/vn-overrides.example.json5) or pass --file=<path>.",
  );
}

function contentTypeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".avif") return "image/avif";
  return "image/png";
}

function r2ArtKey(playerId: string, kind: CustomArtKind): string {
  return `player-art/${playerArtPublicDir(playerId)}/${playerArtPublicFileName(kind)}`;
}

function localFileForLayer(
  entry: CustomPlayerEntry,
  kind: LayerImageKind,
): string | undefined {
  const images = entry.images;
  if (!images) return undefined;
  switch (kind) {
    case "background":
      return images.backgroundFile;
    case "card":
      return images.cardFile;
    case "flag":
      return images.flagFile;
    case "club":
      return images.clubFile;
    case "league":
      return images.leagueFile;
  }
}

async function planCustomPlayerArt(
  entry: CustomPlayerEntry,
  base: Player | null,
  configDir: string,
): Promise<R2ArtAction[]> {
  const actions: R2ArtAction[] = [];
  const images = entry.images;
  const artSourceId = images?.cloneArtFromId ?? entry.cloneFromId;
  const hasComposite = Boolean(images?.compositeFile);

  if (images?.compositeFile) {
    const localPath = path.resolve(configDir, images.compositeFile);
    if (!(await fileExists(localPath))) {
      throw new Error(
        `Custom player ${entry.id}: compositeFile not found at ${localPath}`,
      );
    }
    actions.push({
      kind: "composite",
      op: "upload",
      localPath,
      destKey: r2ArtKey(entry.id, "composite"),
    });
  }

  for (const kind of LAYER_IMAGE_KINDS) {
    const localRel = localFileForLayer(entry, kind);
    if (localRel) {
      const localPath = path.resolve(configDir, localRel);
      if (!(await fileExists(localPath))) {
        throw new Error(
          `Custom player ${entry.id}: ${kind}File not found at ${localPath}`,
        );
      }
      actions.push({
        kind,
        op: "upload",
        localPath,
        destKey: r2ArtKey(entry.id, kind),
      });
      continue;
    }

    // When using a single composite card image, still copy flag & club so Draft Walkout
    // and badge UI keep working cleanly, without duplicating full-card layers.
    const shouldCopyFromSource =
      Boolean(artSourceId) &&
      (!hasComposite || kind === "flag" || kind === "club") &&
      (base === null ||
        artSourceId !== base.id ||
        base.availableImageKinds.includes(kind));

    if (shouldCopyFromSource && artSourceId) {
      actions.push({
        kind,
        op: "copy",
        srcKey: r2ArtKey(artSourceId, kind),
        destKey: r2ArtKey(entry.id, kind),
      });
    }
  }

  return actions;
}

async function executeR2ArtActions(
  client: S3Client,
  bucket: string,
  actions: readonly R2ArtAction[],
): Promise<AvailableImageKind[]> {
  const uploadedKinds = new Set<AvailableImageKind>();
  for (const action of actions) {
    if (action.op === "upload") {
      const bytes = await readFile(action.localPath);
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: action.destKey,
          Body: bytes,
          ContentType: contentTypeForPath(action.localPath),
          CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
        }),
      );
      uploadedKinds.add(action.kind);
      console.log(`  [R2 upload] ${action.localPath} -> ${action.destKey}`);
    } else {
      const exists = await objectExists(client, bucket, action.srcKey);
      if (!exists) {
        console.log(`  [R2 skip] missing source ${action.srcKey}`);
        continue;
      }
      const copySource = `${bucket}/${action.srcKey
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/")}`;
      await client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          CopySource: copySource,
          Key: action.destKey,
          CacheControl: CATALOG_OBJECT_CACHE_CONTROL,
          MetadataDirective: "COPY",
        }),
      );
      uploadedKinds.add(action.kind);
      console.log(`  [R2 copy] ${action.srcKey} -> ${action.destKey}`);
    }
  }
  return [...uploadedKinds];
}

function hasOnlyUnhide(entry: PlayerOverrideEntry): boolean {
  return (
    entry.hidden === false &&
    entry.rating === undefined &&
    entry.position === undefined &&
    entry.altPositions === undefined &&
    entry.auctionable === undefined &&
    entry.programId === undefined &&
    entry.programName === undefined &&
    entry.stats === undefined &&
    entry.playStyles === undefined &&
    entry.traits === undefined
  );
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (!isPostgresConfigured()) {
    throw new Error("DATABASE_URL is not configured. Check .env.local.");
  }

  const configPath = await resolveConfigPath(opts.file);
  const configDir = path.dirname(configPath);
  const raw = await readFile(configPath, "utf8");
  const config = parseVnOverridesConfig(raw);
  const now = Date.now();

  console.log(
    `VN overrides ${opts.apply ? "APPLY" : "DRY-RUN"} file=${path.relative(process.cwd(), configPath)}`,
  );

  const db = getPostgresDb();
  if (opts.apply) {
    await ensurePlayerColorColumns(db);
    await ensurePlayerListIndexes(db);
    await ensureVnProtectionAndAuditSchema(db);
  }

  const expandedOverrides = expandPlayerOverrides(config);
  const customIds = new Set<string>(config.customPlayers.map((entry) => entry.id));

  // ---------------------------------------------------------------------------
  // Phase 1: Program-wide OVR offsets (idempotent via vn_base_rating)
  // ---------------------------------------------------------------------------
  const offsetProgramIds = Object.keys(config.programOvrOffsets);
  let programChanged = 0;
  let programRestored = 0;

  if (offsetProgramIds.length > 0) {
    if (opts.apply) {
      for (const [programId, offset] of Object.entries(config.programOvrOffsets)) {
        await upsertProgramOvrRules(db, [programId], offset, now);
      }
    }
    const programRows = await db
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
          inArray(players.programId, offsetProgramIds),
          inArray(players.eventProgramId, offsetProgramIds),
        ),
      );

    for (const row of programRows) {
      if (expandedOverrides.has(row.id) || customIds.has(row.id)) {
        continue;
      }
      const offset =
        (row.eventProgramId
          ? config.programOvrOffsets[row.eventProgramId]
          : undefined) ??
        (row.programId ? config.programOvrOffsets[row.programId] : undefined);
      if (offset === undefined) {
        continue;
      }

      if (offset === 0) {
        if (row.vnBaseRating !== null) {
          programRestored += 1;
          if (programRestored <= 15) {
            console.log(
              `  [program restore] ${row.id} ${row.name}: ${row.rating} -> ${row.vnBaseRating} (unlock)`,
            );
          }
          if (opts.apply) {
            await db
              .update(players)
              .set({
                rating: row.vnBaseRating,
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
        programOvrOffsets: config.programOvrOffsets,
      });

      if (
        row.rating !== resolved.rating ||
        row.vnBaseRating !== resolved.vnBaseRating ||
        row.vnLockedAt === null
      ) {
        programChanged += 1;
        if (programChanged <= 15) {
          console.log(
            `  [program offset] ${row.id} ${row.name}: ${row.rating} -> ${resolved.rating} (base=${resolved.vnBaseRating})`,
          );
        }
        if (opts.apply) {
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
    if (programChanged > 15) {
      console.log(`  ... and ${programChanged - 15} more program offset updates`);
    }
  }

  // ---------------------------------------------------------------------------
  // Phase 2: Per-player overrides & soft-archives
  // ---------------------------------------------------------------------------
  const overrideIds = [...expandedOverrides.keys()];
  let overrideUpdated = 0;
  let overrideArchived = 0;
  let overrideMissing = 0;

  if (overrideIds.length > 0) {
    const existingRows = await db
      .select({
        id: players.id,
        name: players.name,
        rating: players.rating,
        vnBaseRating: players.vnBaseRating,
        vnLockedAt: players.vnLockedAt,
        archivedAt: players.archivedAt,
        position: players.position,
        altPositions: players.altPositions,
        auctionable: players.auctionable,
        programId: players.programId,
        programName: players.programName,
        eventProgramId: players.eventProgramId,
        stats: players.stats,
        totalStats: players.totalStats,
        playStyles: players.playStyles,
        traits: players.traits,
      })
      .from(players)
      .where(inArray(players.id, overrideIds));

    const byId = new Map(existingRows.map((row) => [row.id, row]));

    for (const [id, entry] of expandedOverrides.entries()) {
      const row = byId.get(id);
      if (!row) {
        if (!customIds.has(id)) {
          overrideMissing += 1;
          console.warn(`  [override missing] player ${id} not found in Postgres`);
        }
        continue;
      }

      const changes: string[] = [];
      const patch: Partial<typeof players.$inferInsert> = {};

      if (entry.rating !== undefined) {
        const resolved = resolveTargetVnRating({
          currentRating: row.rating,
          vnBaseRating: row.vnBaseRating,
          programId: row.programId,
          eventProgramId: row.eventProgramId,
          programOvrOffsets: config.programOvrOffsets,
          explicitRating: entry.rating,
        });
        if (
          row.rating !== resolved.rating ||
          row.vnBaseRating !== resolved.vnBaseRating
        ) {
          patch.rating = resolved.rating;
          patch.vnBaseRating = resolved.vnBaseRating;
          changes.push(`rating ${row.rating}->${resolved.rating}`);
        }
      }
      if (entry.position !== undefined && entry.position !== row.position) {
        patch.position = entry.position;
        changes.push(`pos ${row.position ?? "-"}->${entry.position}`);
      }
      if (entry.altPositions !== undefined) {
        const prev = JSON.stringify(row.altPositions ?? []);
        const next = JSON.stringify(entry.altPositions);
        if (prev !== next) {
          patch.altPositions = entry.altPositions;
          changes.push(`altPositions ${entry.altPositions.join(",")}`);
        }
      }
      if (
        entry.auctionable !== undefined &&
        entry.auctionable !== row.auctionable
      ) {
        patch.auctionable = entry.auctionable;
        changes.push(`auctionable=${entry.auctionable}`);
      }
      if (entry.programId !== undefined && entry.programId !== row.programId) {
        patch.programId = entry.programId;
        changes.push(`programId=${entry.programId}`);
      }
      if (
        entry.programName !== undefined &&
        entry.programName !== row.programName
      ) {
        patch.programName = entry.programName;
        changes.push(`programName=${entry.programName}`);
      }
      if (entry.stats !== undefined && Object.keys(entry.stats).length > 0) {
        const merged = mergeStatOverrides(row.stats ?? [], entry.stats);
        const totalStats = computeTotalStats(merged) ?? row.totalStats ?? null;
        if (JSON.stringify(merged) !== JSON.stringify(row.stats ?? [])) {
          patch.stats = merged;
          patch.totalStats = totalStats;
          changes.push(`stats(${Object.keys(entry.stats).length})`);
        }
      }
      if (entry.playStyles !== undefined) {
        const normalized = normalizePlayStyles(entry.playStyles);
        if (JSON.stringify(normalized) !== JSON.stringify(row.playStyles ?? [])) {
          patch.playStyles = normalized;
          changes.push(`playStyles(${normalized.length})`);
        }
      }
      if (entry.traits !== undefined) {
        const normalized = normalizeTraits(entry.traits);
        if (JSON.stringify(normalized) !== JSON.stringify(row.traits ?? [])) {
          patch.traits = normalized;
          changes.push(`traits(${normalized.length})`);
        }
      }
      if (entry.hidden === true && row.archivedAt === null) {
        patch.archivedAt = now;
        overrideArchived += 1;
        changes.push("archived");
      } else if (entry.hidden === false && row.archivedAt !== null) {
        patch.archivedAt = null;
        changes.push("unarchived");
      }

      if (hasOnlyUnhide(entry)) {
        if (row.vnLockedAt !== null) {
          patch.vnLockedAt = null;
          changes.push("unlock");
        }
      } else if (row.vnLockedAt === null || changes.length > 0) {
        patch.vnLockedAt = nextVnLockedAt(row.vnLockedAt, now);
      }

      if (changes.length > 0 || (patch.vnLockedAt !== undefined && row.vnLockedAt === null)) {
        overrideUpdated += 1;
        console.log(
          `  [override] ${row.id} ${row.name}: ${changes.join(", ") || "lock"}`,
        );
        if (opts.apply) {
          await db.update(players).set(patch).where(eq(players.id, row.id));
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Phase 3: Custom VN-only players (upsert + R2 art upload/copy)
  // ---------------------------------------------------------------------------
  const catalog = getPlayerCatalog();
  let customUpserted = 0;
  let r2Client: S3Client | null = null;
  const bucket = catalogBucket();

  if (config.customPlayers.length > 0 && opts.apply && !opts.skipR2) {
    r2Client = createS3Client();
  }

  for (const entry of config.customPlayers) {
    const base = entry.cloneFromId ? await catalog.getById(entry.cloneFromId) : null;
    if (entry.cloneFromId && !base) {
      throw new Error(
        `Custom player ${entry.id}: cloneFromId "${entry.cloneFromId}" was not found in Postgres.`,
      );
    }

    const artActions = await planCustomPlayerArt(entry, base, configDir);
    const plannedKinds: AvailableImageKind[] = [
      ...new Set(artActions.map((a) => a.kind)),
    ];
    const previewPlayer = buildCustomVnPlayer(entry, base, plannedKinds, now);

    console.log(
      `  [custom] ${previewPlayer.id} ${previewPlayer.name} (${previewPlayer.rating} ${previewPlayer.position ?? "?"})` +
        (entry.cloneFromId ? ` clonedFrom=${entry.cloneFromId}` : "") +
        ` art=${artActions.map((a) => `${a.op}:${a.kind}`).join(",") || "none"}`,
    );

    if (opts.apply) {
      let finalKinds: AvailableImageKind[] = [];
      if (r2Client && artActions.length > 0) {
        finalKinds = await executeR2ArtActions(r2Client, bucket, artActions);
      } else {
        // Preserve existing image kinds if --skip-r2 was passed on an existing custom card.
        const existingCustom = await catalog.getById(entry.id);
        finalKinds = existingCustom?.availableImageKinds ?? [];
      }

      const customPlayer = buildCustomVnPlayer(entry, base, finalKinds, now);
      await catalog.upsertPlayer(customPlayer, [], {
        allowLockedOverwrite: true,
        vnLockedAt: now,
        archivedAt: null,
      });
      customUpserted += 1;
    } else {
      customUpserted += 1;
    }
  }

  if (
    opts.apply &&
    (programChanged > 0 ||
      programRestored > 0 ||
      overrideUpdated > 0 ||
      customUpserted > 0)
  ) {
    await recordVnAuditLog(db, {
      action: "cli_override",
      source: "cli",
      summary: `CLI vn:apply (${path.basename(configPath)}): program=${programChanged}, restored=${programRestored}, overrides=${overrideUpdated}, custom=${customUpserted}`,
      programIds: offsetProgramIds,
      affectedCount:
        programChanged + programRestored + overrideUpdated + customUpserted,
      details: {
        file: path.relative(process.cwd(), configPath),
        programOvrOffsets: config.programOvrOffsets,
        programChanged,
        programRestored,
        overrideUpdated,
        overrideArchived,
        customUpserted,
      },
      createdAt: now,
    });
  }

  clearPlayerListCache();

  console.log(
    `\nSummary (${opts.apply ? "APPLIED" : "DRY-RUN"}): ` +
      `programOffsets=${programChanged} programRestored=${programRestored} ` +
      `playerOverrides=${overrideUpdated} archived=${overrideArchived} missingOverrides=${overrideMissing} ` +
      `customPlayers=${customUpserted}`,
  );
  if (!opts.apply) {
    console.log("Dry run complete. Re-run with --apply to write changes.");
  } else {
    console.log(
      "Applied to Postgres/R2. If deployed to Vercel, invalidate cache with:\n  npx vercel cache invalidate --tag player-list --yes",
    );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
