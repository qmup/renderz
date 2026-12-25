import { programLogoSrc } from "@/lib/catalog/programs";
import { getPlayerCatalog } from "@/lib/catalog/runtime";
import type { DraftConfig, DraftStatus } from "@/lib/draft/engine";
import { readStoredDraftConfigs } from "@/lib/draft/sync";
import type { PlayerSummary } from "@/lib/domain/player";

/** Active drafts that opened within the last 72 hours display the "NEW" badge. */
const NEW_DRAFT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const RIVALS_POOL_B_TIERS = [
  {
    ovr: 121,
    tierOddsPct: 4,
    playerIds: [
      "30924099", // Elia (LM)
      "30924095", // Nasri (CAM)
      "30924091", // Nesta (CB)
      "30924073", // Giuly (RM)
      "30924041", // Carrick (CM)
      "30924029", // Cole (RW)
      "30924003", // Kohler (CB)
      "24055325", // Pau Cubarsí (CB)
      "24055319", // Nico Williams (LW)
      "24055315", // Pedri (CM)
      "24055301", // Gakpo (LM)
      "24055299", // Dumfries (RB)
      "24055295", // Barella (CM)
      "24055281", // Esposito (ST)
      "24055267", // Cherki (RW)
      "24055263", // Martínez (GK)
      "24055255", // Otamendi (CB)
      "24055247", // Marquinhos (CB)
      "24055243", // Casemiro (CDM)
      "24055237", // Endrick (ST)
      "24055231", // Kimmich (CDM)
      "24055229", // Kane (ST)
      "24055209", // Musiala (CAM)
    ],
  },
  {
    ovr: 120,
    tierOddsPct: 6,
    playerIds: [
      "24055327", // Unai Simón (GK)
      "24055313", // Oyarzabal (ST)
      "24055303", // Summerville (LM)
      "24055297", // van Bommel (LW)
      "24055293", // Scalvini (CB)
      "24055285", // Kayode (RB)
      "24055269", // Da Cunha (CDM)
    ],
  },
  {
    ovr: 119,
    tierOddsPct: 8,
    playerIds: [
      "30924033", // Aimar (CAM)
      "30924051", // Sócrates (CAM)
    ],
  },
] as const;

const SHAPESHIFTERS_POOL_B_TIERS = [
  {
    ovr: 121,
    tierOddsPct: 4,
    playerIds: [
      "24055909", // Adeyemi (CM)
      "24055911", // Güler (ST)
      "24055905", // João Neves (CAM)
      "24055908", // Szoboszlai (RB)
    ],
  },
  {
    ovr: 120,
    tierOddsPct: 6,
    playerIds: [
      "24055919", // Lukaku (CB)
      "24055915", // O'Reilly (CAM)
      "24055917", // Rabiot (ST)
      "24055913", // Tonali (RW)
      "24055970", // Dybala (CDM)
    ],
  },
  {
    ovr: 119,
    tierOddsPct: 8,
    playerIds: [
      "24055923", // De Cuyper (LW)
      "24055925", // Douglas Luiz (CB)
      "24055927", // Giroud (GK)
      "24055921", // Lewis-Skelly (CM)
      "24055968", // Dybala (CAM)
    ],
  },
] as const;

const STANDARD_POOL_C_BUCKETS = [
  { ovr: 118, displayOddsPct: 16.1 },
  { ovr: 117, displayOddsPct: 16.1 },
  { ovr: 116, displayOddsPct: 16.1 },
  { ovr: 115, displayOddsPct: 16.1 },
  { ovr: 114, displayOddsPct: 16.1 },
] as const;

export const DRAFT_CATALOG: readonly DraftConfig[] = [
  {
    slug: "rivals-e",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft E",
    titleVi: "Chiêu Mộ Rivals E",
    startsAt: "2026-12-10T01:00:00Z",
    endsAt: "2026-12-17T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "30924071", displayOddsPct: 0.15 }, // Thuram (RB, 124)
      { playerId: "30924067", displayOddsPct: 0.6 }, // Ribéry (LM, 123)
      { playerId: "30924061", displayOddsPct: 0.75 }, // Matuidi (CDM, 122)
    ],
    poolB: RIVALS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "rivals-f",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft F",
    titleVi: "Chiêu Mộ Rivals F",
    startsAt: "2026-12-13T01:00:00Z",
    endsAt: "2026-12-20T01:00:00Z",
    isNew: true,
    tradeablePct: 1,
    poolA: [
      { playerId: "30924083", displayOddsPct: 0.15 }, // Totti (ST, 124)
      { playerId: "30924087", displayOddsPct: 0.6 }, // Buffon (GK, 123)
      { playerId: "30924081", displayOddsPct: 0.75 }, // De Rossi (CDM, 122)
    ],
    poolB: RIVALS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "stellar-sagittarius",
    programId: "PROGRAM_STELLAR27",
    titleEn: "Stellar Sagittarius Draft",
    titleVi: "Chiêu Mộ Chòm Sao Nhân Mã",
    startsAt: "2026-12-10T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "30924201", displayOddsPct: 0.15 }, // Essien (CDM, 124)
      { playerId: "24055405", displayOddsPct: 0.2 }, // Ødegaard (CM, 123)
      { playerId: "24055407", displayOddsPct: 0.2 }, // Frimpong (RB, 123)
      { playerId: "24055413", displayOddsPct: 0.2 }, // Huerta (LW, 123)
      { playerId: "24055401", displayOddsPct: 0.25 }, // Maddison (CM, 122)
      { playerId: "24055403", displayOddsPct: 0.25 }, // Wood (ST, 122)
      { playerId: "24055409", displayOddsPct: 0.25 }, // Vega (LW, 122)
    ],
    poolB: [
      {
        ovr: 121,
        tierOddsPct: 4,
        playerIds: [
          "24055415", // Carrillo (LM)
          "30921703", // Di Natale (ST)
          "24054015", // Diogo Nascimento (CM)
          "24055417", // Høgh (ST)
          "24051607", // Ream (CB)
          "24051605", // Shaqiri (RW)
          "24054001", // Steijn (CAM)
          "24055411", // Sánchez (RB)
          "24054005", // Tsygankov (RW)
        ],
      },
      {
        ovr: 120,
        tierOddsPct: 6,
        playerIds: [
          "24054017", // André Gomes (GK)
          "24054019", // Bos (LB)
          "24055419", // Bushiri (CB)
          "24051611", // Fayzullaev (RM)
          "24051609", // Forsberg (CAM)
          "24055421", // Nedeljković (RB)
          "24051601", // Nübel (GK)
          "24054021", // Pasveer (GK)
        ],
      },
      {
        ovr: 119,
        tierOddsPct: 8,
        playerIds: [
          "24051619", // Bassogog (RM)
          "24051603", // Bergwijn (CAM)
          "24054023", // Gaaei (RB)
          "24055423", // Goodman (GK)
          "24051613", // Hagi (CAM)
          "24051617", // Long (CB)
          "24054027", // Miszta (GK)
          "24054025", // Murilo (RM)
          "24055425", // Neil (CDM)
        ],
      },
    ],
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "rivals-g",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft G",
    titleVi: "Chiêu Mộ Rivals G",
    startsAt: "2026-12-17T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "30924103", displayOddsPct: 0.15 }, // van Persie (ST, 124)
      { playerId: "30924107", displayOddsPct: 0.6 }, // Kuyt (CM, 123)
      { playerId: "30924097", displayOddsPct: 0.75 }, // van der Vaart (CAM, 122)
    ],
    poolB: RIVALS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "shapeshifters-a",
    programId: "PROGRAM_SS27",
    titleEn: "Shapeshifters Draft A",
    titleVi: "Chiêu Mộ Shapeshifters A",
    startsAt: "2026-12-17T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "24055985", displayOddsPct: 0.15 }, // Maguire (ST, 122)
      { playerId: "30924709", displayOddsPct: 0.3 }, // Akinfenwa (CB, 123)
      { playerId: "30924719", displayOddsPct: 0.3 }, // Fellaini (LW, 123)
      { playerId: "24055983", displayOddsPct: 0.375 }, // Neuer (CM, 122)
      { playerId: "30924701", displayOddsPct: 0.375 }, // Gerrard (RW, 124)
    ],
    poolB: SHAPESHIFTERS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "rivals-h",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft H",
    titleVi: "Chiêu Mộ Rivals H",
    startsAt: "2026-12-20T01:00:00Z",
    endsAt: "2026-12-27T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "30924113", displayOddsPct: 0.15 }, // Iniesta (CM, 124)
      { playerId: "30924127", displayOddsPct: 0.6 }, // Carles Puyol (CB, 123)
      { playerId: "30924123", displayOddsPct: 0.75 }, // Míchel Salgado (RB, 122)
    ],
    poolB: RIVALS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
  {
    slug: "shapeshifters-b",
    programId: "PROGRAM_SS27",
    titleEn: "Shapeshifters Draft B",
    titleVi: "Chiêu Mộ Shapeshifters B",
    startsAt: "2026-12-20T01:00:00Z",
    endsAt: "2026-12-27T01:00:00Z",
    tradeablePct: 1,
    poolA: [
      { playerId: "30924703", displayOddsPct: 0.15 }, // Cafu (CDM, 124)
      { playerId: "24055901", displayOddsPct: 0.3 }, // Davies (ST, 123)
      { playerId: "30924705", displayOddsPct: 0.3 }, // Koller (GK, 123)
      { playerId: "24055903", displayOddsPct: 0.375 }, // Valverde (RB, 122)
      { playerId: "30924707", displayOddsPct: 0.375 }, // Campos (ST, 122)
    ],
    poolB: SHAPESHIFTERS_POOL_B_TIERS,
    poolC: STANDARD_POOL_C_BUCKETS,
  },
];

export function draftStatusAt(draft: DraftConfig, nowMs = Date.now()): DraftStatus {
  const start = Date.parse(draft.startsAt);
  const end = Date.parse(draft.endsAt);
  if (nowMs >= end) return "ended";
  if (nowMs < start) return "upcoming";
  return "active";
}

/**
 * Active + upcoming drafts merged together (excluding ended drafts), sorted
 * newest / furthest into the future first (`endsAt` desc, then `startsAt` desc).
 */
export function listVisibleDrafts(
  catalog: readonly DraftConfig[] = DRAFT_CATALOG,
  nowMs = Date.now(),
): DraftConfig[] {
  return catalog
    .filter((draft) => draftStatusAt(draft, nowMs) !== "ended")
    .sort((a, b) => {
      const endDiff = Date.parse(b.endsAt) - Date.parse(a.endsAt);
      if (endDiff !== 0) return endDiff;
      const startDiff = Date.parse(b.startsAt) - Date.parse(a.startsAt);
      if (startDiff !== 0) return startDiff;
      return a.slug.localeCompare(b.slug);
    });
}

export function findDraftConfig(
  slug: string,
  catalog: readonly DraftConfig[] = DRAFT_CATALOG,
): DraftConfig | undefined {
  const target = slug.trim().toLowerCase();
  return catalog.find(
    (draft) =>
      draft.slug.toLowerCase() === target ||
      draft.sourceSlug?.toLowerCase() === target,
  );
}

export async function loadDraftCatalog(): Promise<readonly DraftConfig[]> {
  try {
    const stored = await readStoredDraftConfigs();
    if (stored.length > 0) {
      return stored;
    }
  } catch {
    // Fall back to static seed catalog when Postgres is unavailable.
  }
  return DRAFT_CATALOG;
}

export async function loadDraftConfig(
  slug: string,
): Promise<DraftConfig | undefined> {
  const catalog = await loadDraftCatalog();
  return findDraftConfig(slug, catalog);
}

export function isDraftNewAt(draft: DraftConfig, nowMs = Date.now()): boolean {
  if (draft.isNew) {
    return true;
  }
  const start = Date.parse(draft.startsAt);
  const end = Date.parse(draft.endsAt);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    nowMs >= start &&
    nowMs < end &&
    nowMs - start <= NEW_DRAFT_WINDOW_MS
  );
}

export type DraftNavOption = {
  slug: string;
  programId: string;
  programLogo?: string;
  titleEn: string;
  titleVi: string;
  startsAt: string;
  endsAt: string;
  status: DraftStatus;
  isNew?: boolean;
  poolACount: number;
};

export type HydratedDraftCard = DraftNavOption & {
  tradeablePct: number;
  featuredPlayers: PlayerSummary[];
};

export type HydratedDraft = {
  config: DraftConfig;
  status: DraftStatus;
  programLogo?: string;
  playersById: Record<string, PlayerSummary>;
  drafts: DraftNavOption[];
};

export function collectDraftPlayerIds(config: DraftConfig): string[] {
  const ids = new Set<string>();
  for (const entry of config.poolA) {
    ids.add(entry.playerId);
  }
  for (const tier of config.poolB) {
    for (const id of tier.playerIds) {
      ids.add(id);
    }
  }
  return [...ids];
}

function toNavOption(item: DraftConfig, nowMs: number): DraftNavOption {
  return {
    slug: item.slug,
    programId: item.programId,
    programLogo: programLogoSrc(item.programId),
    titleEn: item.titleEn,
    titleVi: item.titleVi,
    startsAt: item.startsAt,
    endsAt: item.endsAt,
    status: draftStatusAt(item, nowMs),
    isNew: isDraftNewAt(item, nowMs),
    poolACount: item.poolA.length,
  };
}

export async function loadHydratedDraftIndex(
  nowMs = Date.now(),
): Promise<{ drafts: HydratedDraftCard[]; nowMs: number }> {
  const draftCatalog = await loadDraftCatalog();
  const visible = listVisibleDrafts(draftCatalog, nowMs);
  const featuredIds = new Set<string>();
  for (const draft of visible) {
    for (const entry of draft.poolA) {
      featuredIds.add(entry.playerId);
    }
  }
  const catalog = getPlayerCatalog();
  const summaries = await catalog.listByIds([...featuredIds]);
  const byId = new Map<string, PlayerSummary>(summaries.map((s) => [s.id, s]));

  return {
    nowMs,
    drafts: visible.map((draft) => ({
      ...toNavOption(draft, nowMs),
      tradeablePct: draft.tradeablePct,
      featuredPlayers: draft.poolA.flatMap((entry) => {
        const player = byId.get(entry.playerId);
        return player ? [player] : [];
      }),
    })),
  };
}

export async function loadHydratedDraft(
  slug: string,
  nowMs = Date.now(),
): Promise<HydratedDraft | null> {
  const draftCatalog = await loadDraftCatalog();
  const config = findDraftConfig(slug, draftCatalog);
  if (!config) {
    return null;
  }
  const resolvedConfig: DraftConfig = {
    ...config,
    isNew: isDraftNewAt(config, nowMs),
  };
  const ids = collectDraftPlayerIds(resolvedConfig);
  const catalog = getPlayerCatalog();
  const summaries = await catalog.listByIds(ids);
  const playersById: Record<string, PlayerSummary> = {};
  for (const summary of summaries) {
    playersById[summary.id] = summary;
  }

  const visible = listVisibleDrafts(draftCatalog, nowMs);
  const navSource = visible.some((item) => item.slug === resolvedConfig.slug)
    ? visible
    : [resolvedConfig, ...visible];

  return {
    config: resolvedConfig,
    status: draftStatusAt(resolvedConfig, nowMs),
    programLogo: programLogoSrc(resolvedConfig.programId),
    playersById,
    drafts: navSource.map((item) => toNavOption(item, nowMs)),
  };
}
