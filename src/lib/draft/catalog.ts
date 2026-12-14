import { programLogoSrc } from "@/lib/catalog/programs";
import { getPlayerCatalog } from "@/lib/catalog/runtime";
import type { DraftConfig } from "@/lib/draft/engine";
import type { PlayerSummary } from "@/lib/domain/player";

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
    badgeEn: "Live",
    badgeVi: "Đang diễn ra",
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
    badgeEn: "New",
    badgeVi: "Mới",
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
    badgeEn: "Live",
    badgeVi: "Đang diễn ra",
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
];

export const DEFAULT_DRAFT_SLUG = DRAFT_CATALOG[0]!.slug;

export function findDraftConfig(slug: string): DraftConfig | undefined {
  return DRAFT_CATALOG.find((draft) => draft.slug === slug);
}

export type DraftNavOption = {
  slug: string;
  programId: string;
  programLogo?: string;
  titleEn: string;
  titleVi: string;
  badgeEn?: string;
  badgeVi?: string;
  poolACount: number;
};

export type HydratedDraft = {
  config: DraftConfig;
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

export async function loadHydratedDraft(slug: string): Promise<HydratedDraft | null> {
  const config = findDraftConfig(slug);
  if (!config) {
    return null;
  }
  const ids = collectDraftPlayerIds(config);
  const catalog = getPlayerCatalog();
  const summaries = await catalog.listByIds(ids);
  const playersById: Record<string, PlayerSummary> = {};
  for (const summary of summaries) {
    playersById[summary.id] = summary;
  }

  return {
    config,
    programLogo: programLogoSrc(config.programId),
    playersById,
    drafts: DRAFT_CATALOG.map((item) => ({
      slug: item.slug,
      programId: item.programId,
      programLogo: programLogoSrc(item.programId),
      titleEn: item.titleEn,
      titleVi: item.titleVi,
      badgeEn: item.badgeEn,
      badgeVi: item.badgeVi,
      poolACount: item.poolA.length,
    })),
  };
}
