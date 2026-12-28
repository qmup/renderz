import { programLogoSrc } from "@/lib/catalog/programs";
import { getPlayerCatalog } from "@/lib/catalog/runtime";
import { readStoredDraftConfigs } from "@/lib/draft/sync";
import {
  ENDING_SOON_WINDOW_MS,
  compareDraftsAt,
  draftStatusAt,
  isDraftEndingSoonAt,
  partitionPoolAPlayers,
  sortDraftsForDisplay,
  type DraftConfig,
  type HydratedDraftCard,
  type PartitionedPoolA,
} from "@/lib/draft/types";
import { MAX_PLAYER_ID_LOOKUP, type PlayerSummary } from "@/lib/domain/player";

export {
  ENDING_SOON_WINDOW_MS,
  compareDraftsAt,
  draftStatusAt,
  isDraftEndingSoonAt,
  partitionPoolAPlayers,
  sortDraftsForDisplay,
  type HydratedDraftCard,
  type PartitionedPoolA,
};

export const DRAFT_CATALOG: readonly DraftConfig[] = [
  {
    slug: "rivals-e",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft E",
    titleVi: "Mở Thẻ Rivals E",
    startsAt: "2026-12-10T01:00:00Z",
    endsAt: "2026-12-17T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/rv27-background.a409fdf03c.jpg",
    themeColor: "#060606",
    poolA: [
      { playerId: "30924071", ovr: 124 }, // Thuram (RB, 124)
      { playerId: "30924067", ovr: 123 }, // Ribéry (LM, 123)
      { playerId: "30924061", ovr: 122 }, // Matuidi (CDM, 122)
    ],
  },
  {
    slug: "rivals-f",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft F",
    titleVi: "Mở Thẻ Rivals F",
    startsAt: "2026-12-13T01:00:00Z",
    endsAt: "2026-12-20T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/rv27-background.a409fdf03c.jpg",
    themeColor: "#060606",
    poolA: [
      { playerId: "30924083", ovr: 124 }, // Totti (ST, 124)
      { playerId: "30924087", ovr: 123 }, // Buffon (GK, 123)
      { playerId: "30924081", ovr: 122 }, // De Rossi (CDM, 122)
    ],
  },
  {
    slug: "stellar-sagittarius",
    programId: "PROGRAM_STELLAR27",
    titleEn: "Stellar Sagittarius Draft",
    titleVi: "Mở Thẻ Chòm Sao Nhân Mã",
    startsAt: "2026-12-10T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/stellar27-walkout.483fc19db7.jpg",
    themeColor: "#050508",
    poolA: [
      { playerId: "30924201", ovr: 124 }, // Essien (CDM, 124)
      { playerId: "24055405", ovr: 123 }, // Ødegaard (CM, 123)
      { playerId: "24055407", ovr: 123 }, // Frimpong (RB, 123)
      { playerId: "24055413", ovr: 123 }, // Huerta (LW, 123)
      { playerId: "24055401", ovr: 122 }, // Maddison (CM, 122)
      { playerId: "24055403", ovr: 122 }, // Wood (ST, 122)
      { playerId: "24055409", ovr: 122 }, // Vega (LW, 122)
    ],
  },
  {
    slug: "rivals-g",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft G",
    titleVi: "Mở Thẻ Rivals G",
    startsAt: "2026-12-17T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/rv27-background.a409fdf03c.jpg",
    themeColor: "#060606",
    poolA: [
      { playerId: "30924103", ovr: 124 }, // van Persie (ST, 124)
      { playerId: "30924107", ovr: 123 }, // Kuyt (CM, 123)
      { playerId: "30924097", ovr: 122 }, // van der Vaart (CAM, 122)
    ],
  },
  {
    slug: "shapeshifters-a",
    programId: "PROGRAM_SS27",
    titleEn: "Shapeshifters Draft A",
    titleVi: "Mở Thẻ Shapeshifters A",
    startsAt: "2026-12-17T01:00:00Z",
    endsAt: "2026-12-24T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/ss27-background.ec0f2d7f07.jpg",
    themeColor: "#040707",
    poolA: [
      { playerId: "24055985", ovr: 122 }, // Maguire (ST, 122)
      { playerId: "30924709", ovr: 123 }, // Akinfenwa (CB, 123)
      { playerId: "30924719", ovr: 123 }, // Fellaini (LW, 123)
      { playerId: "24055983", ovr: 122 }, // Neuer (CM, 122)
      { playerId: "30924701", ovr: 124 }, // Gerrard (RW, 124)
    ],
  },
  {
    slug: "rivals-h",
    programId: "PROGRAM_RV27",
    titleEn: "Rivals Draft H",
    titleVi: "Mở Thẻ Rivals H",
    startsAt: "2026-12-20T01:00:00Z",
    endsAt: "2026-12-27T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/rv27-background.a409fdf03c.jpg",
    themeColor: "#060606",
    poolA: [
      { playerId: "30924113", ovr: 124 }, // Iniesta (CM, 124)
      { playerId: "30924127", ovr: 123 }, // Carles Puyol (CB, 123)
      { playerId: "30924123", ovr: 122 }, // Míchel Salgado (RB, 122)
    ],
  },
  {
    slug: "shapeshifters-b",
    programId: "PROGRAM_SS27",
    titleEn: "Shapeshifters Draft B",
    titleVi: "Mở Thẻ Shapeshifters B",
    startsAt: "2026-12-20T01:00:00Z",
    endsAt: "2026-12-27T01:00:00Z",
    backgroundUrl: "https://vn.fcmhub.com/media/poster/ss27-background.ec0f2d7f07.jpg",
    themeColor: "#040707",
    poolA: [
      { playerId: "30924703", ovr: 124 }, // Cafu (CDM, 124)
      { playerId: "24055901", ovr: 123 }, // Davies (ST, 123)
      { playerId: "30924705", ovr: 123 }, // Koller (GK, 123)
      { playerId: "24055903", ovr: 122 }, // Valverde (RB, 122)
      { playerId: "30924707", ovr: 122 }, // Campos (ST, 122)
    ],
  },
];

/**
 * Convert an upstream FCMHub poster URL (`https://vn.fcmhub.com/media/...`) into
 * a same-origin cached proxy path so the browser never hits hotlink 403s.
 */
export function draftBackgroundSrc(
  backgroundUrl: string | undefined,
): string | undefined {
  if (!backgroundUrl) return undefined;
  const trimmed = backgroundUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase() === "vn.fcmhub.com" &&
      parsed.pathname.startsWith("/media/")
    ) {
      const segments = parsed.pathname
        .split("/")
        .filter(Boolean)
        .map((segment) => encodeURIComponent(segment));
      if (segments.length >= 2) {
        return `/api/images/draft-bg/${segments.join("/")}`;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Non-ended (Upcoming + Active) drafts ordered Upcoming first, then Active.
 */
export function listVisibleDrafts(
  catalog: readonly DraftConfig[] = DRAFT_CATALOG,
  nowMs = Date.now(),
): DraftConfig[] {
  return sortDraftsForDisplay(
    catalog.filter((draft) => draftStatusAt(draft, nowMs) !== "ended"),
    nowMs,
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

export async function loadHydratedDraftIndex(
  nowMs = Date.now(),
): Promise<{ drafts: HydratedDraftCard[]; nowMs: number }> {
  const draftCatalog = await loadDraftCatalog();
  const ordered = listVisibleDrafts(draftCatalog, nowMs);
  const poolAIds = new Set<string>();
  for (const draft of ordered) {
    for (const entry of draft.poolA) {
      poolAIds.add(entry.playerId);
    }
  }

  const allIds = [...poolAIds];
  const chunks: string[][] = [];
  for (let i = 0; i < allIds.length; i += MAX_PLAYER_ID_LOOKUP) {
    chunks.push(allIds.slice(i, i + MAX_PLAYER_ID_LOOKUP));
  }
  const catalog = getPlayerCatalog();
  const summaryBatches = await Promise.all(
    chunks.map((chunk) => catalog.listByIds(chunk)),
  );
  const byId = new Map<string, PlayerSummary>();
  for (const batch of summaryBatches) {
    for (const summary of batch) {
      byId.set(summary.id, summary);
    }
  }

  return {
    nowMs,
    drafts: ordered.map((draft) => ({
      slug: draft.slug,
      programId: draft.programId,
      programLogo: programLogoSrc(draft.programId),
      backgroundImage: draftBackgroundSrc(draft.backgroundUrl),
      themeColor: draft.themeColor,
      titleEn: draft.titleEn,
      titleVi: draft.titleVi,
      startsAt: draft.startsAt,
      endsAt: draft.endsAt,
      status: draftStatusAt(draft, nowMs),
      poolAPlayers: draft.poolA.flatMap((entry) => {
        const player = byId.get(entry.playerId);
        return player ? [player] : [];
      }),
    })),
  };
}
