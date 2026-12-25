import { CURRENT_PARSE_VERSION } from "@/lib/catalog/parse-version";
import {
  RENDERZ_PROGRAM_CATALOG,
  isCrossEventProgram,
  normalizeProgramKey,
  programEventLabel,
} from "@/lib/catalog/programs";
import {
  isPlayerCardImageKind,
  parsePlayerId,
  playStyleImageKind,
  playerImageKindSchema,
  playerSchema,
  sortPlayStylesByLevelDesc,
  traitImageKind,
  type AvailableImageKind,
  type PlayStyle,
  type Player,
  type PlayerAssetRow,
  type PlayerImageKind,
  type PlayerStat,
  type PlayerTrait,
} from "@/lib/domain/player";
import { extractFcmhubLoaderData } from "@/lib/providers/fcmhub/turbo-stream";

export const FCMHUB_VN_ORIGIN = "https://vn.fcmhub.com";

const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Canonical EA numeric PlayStyle IDs & keys matching stored R2 icons and /best ranker. */
const CANONICAL_PLAYSTYLE_BY_KEY: Readonly<
  Record<string, { id: string; key: string; name: string }>
> = {
  "penalty-expert": {
    id: "-1104988062",
    key: "PLAYSTYLE_PENALTY_EXPERT",
    name: "Penalty Expert",
  },
  guardian: {
    id: "-1553605567",
    key: "PLAYSTYLE_HARD_TACKLE_MASTER",
    name: "Guardian",
  },
  accelerator: {
    id: "-1765936151",
    key: "PLAYSTYLE_ACCELERATOR",
    name: "Accelerator",
  },
  relentless: {
    id: "-250683139",
    key: "PLAYSTYLE_RELENTLESS_STAMINA",
    name: "Relentless",
  },
  "power-shot": {
    id: "-448784202",
    key: "PLAYSTYLE_POWER_SHOT",
    name: "Power Shot",
  },
  trickster: {
    id: "1012306335",
    key: "PLAYSTYLE_TRICKSTER",
    name: "Trickster",
  },
  rapid: {
    id: "1053064152",
    key: "PLAYSTYLE_SPEED_DRIBBLER",
    name: "Rapid",
  },
  "clinical-finisher": {
    id: "1181482826",
    key: "PLAYSTYLE_CLINICAL_FINISHER",
    name: "Clinical Finisher",
  },
  "precision-header": {
    id: "12683081",
    key: "PLAYSTYLE_AERIAL_DEFENSE",
    name: "Precision Header",
  },
  "whipped-cross": {
    id: "1364030819",
    key: "PLAYSTYLE_WHIPPED_CROSSER",
    name: "Whipped Cross",
  },
  "rush-out": {
    id: "1687062750",
    key: "PLAYSTYLE_SUPER_RUSH",
    name: "Rush Out",
  },
  "tiki-taka": {
    id: "177179597",
    key: "PLAYSTYLE_TIKI_TAKA",
    name: "Tiki Taka",
  },
  "finesse-expert": {
    id: "187923184",
    key: "PLAYSTYLE_FINESSE_SHOT",
    name: "Finesse Expert",
  },
  bruiser: {
    id: "1880083842",
    key: "PLAYSTYLE_INTIMIDATOR",
    name: "Bruiser",
  },
  "chip-shot": {
    id: "1880350547",
    key: "PLAYSTYLE_CHIP_MASTER",
    name: "Chip Shot",
  },
  "dead-ball": {
    id: "221589016",
    key: "PLAYSTYLE_DEAD_BALL",
    name: "Dead Ball",
  },
  "bullet-pass": {
    id: "241666764",
    key: "PLAYSTYLE_BULLET_PASS",
    name: "Bullet pass",
  },
  "incisive-through-pass": {
    id: "269342936",
    key: "PLAYSTYLE_INCISIVE_THROUGH",
    name: "Incisive Through Pass",
  },
  deflector: {
    id: "569209936",
    key: "PLAYSTYLE_DEFLECTOR",
    name: "Deflector",
  },
  "driven-lob-through": {
    id: "818855564",
    key: "PLAYSTYLE_DRIVEN_LOB_THROUGH",
    name: "Driven Lob Through",
  },
  anticipate: {
    id: "987634376",
    key: "PLAYSTYLE_STAND_TACKLE_MASTER",
    name: "Anticipate",
  },
};

/** Canonical EA numeric Trait IDs matching stored R2 icons and fcm-vi translations. */
const CANONICAL_TRAIT_BY_KEY: Readonly<
  Record<string, { id: string; key: string; name: string }>
> = {
  "long-throw": { id: "1", key: "traits_title_1", name: "Long Throw" },
  "powerful-driven-free-kick": {
    id: "2",
    key: "traits_title_2",
    name: "Powerful Driven Free Kick",
  },
  "injury-prone": { id: "4", key: "traits_title_4", name: "Injury Prone" },
  "solid-player": { id: "5", key: "traits_title_5", name: "Solid Player" },
  "avoids-weaker-foot": {
    id: "6",
    key: "traits_title_6",
    name: "Avoids Weaker Foot",
  },
  "dives-into-tackles": {
    id: "7",
    key: "traits_title_7",
    name: "Dives Into Tackles",
  },
  "tries-to-beat-offside-trap": {
    id: "8",
    key: "traits_title_8",
    name: "Tries to Beat Offside Trap",
  },
  selfish: { id: "9", key: "traits_title_9", name: "Selfish" },
  leadership: { id: "10", key: "traits_title_10", name: "Leadership" },
  "early-crosser": { id: "12", key: "traits_title_12", name: "Early Crosser" },
  "finesse-shot": { id: "13", key: "traits_title_13", name: "Finesse Shot" },
  flair: { id: "14", key: "traits_title_14", name: "Flair" },
  "long-passer": { id: "15", key: "traits_title_15", name: "Long Passer" },
  "long-shot-taker": {
    id: "16",
    key: "traits_title_16",
    name: "Long Shot Taker",
  },
  "speed-dribbler": {
    id: "17",
    key: "traits_title_17",
    name: "Speed Dribbler",
  },
  "play-maker": { id: "18", key: "traits_title_18", name: "Play Maker" },
  playmaker: { id: "18", key: "traits_title_18", name: "Play Maker" },
  "pushes-up-for-corners": {
    id: "19",
    key: "traits_title_19",
    name: "Pushes Up For Corners",
  },
  puncher: { id: "20", key: "traits_title_20", name: "Puncher" },
  "long-thrower-gk": {
    id: "21",
    key: "traits_title_21",
    name: "Long Thrower (GK)",
  },
  "long-thrower": {
    id: "21",
    key: "traits_title_21",
    name: "Long Thrower (GK)",
  },
  "power-header": { id: "22", key: "traits_title_22", name: "Power Header" },
  "one-on-ones-gk": {
    id: "23",
    key: "traits_title_23",
    name: "One on Ones (GK)",
  },
  "one-on-ones": {
    id: "23",
    key: "traits_title_23",
    name: "One on Ones (GK)",
  },
  "giant-throw": { id: "24", key: "traits_title_24", name: "Giant Throw" },
  "outside-foot-shot": {
    id: "25",
    key: "traits_title_25",
    name: "Outside Foot Shot",
  },
  "second-wind": { id: "28", key: "traits_title_28", name: "Second Wind" },
  "acrobatic-clearance": {
    id: "29",
    key: "traits_title_29",
    name: "Acrobatic Clearance",
  },
};

const ATTRIBUTE_TO_STAT_KEY: Readonly<Record<string, string>> = {
  acceleration: "acc",
  sprintSpeed: "spd",
  finishing: "fin",
  longShot: "lsa",
  shotPower: "sho",
  positioning: "pos",
  volleys: "vol",
  penalties: "pen",
  shortPassing: "spa",
  longPassing: "lpa",
  vision: "vis",
  crossing: "cro",
  curve: "cur",
  freeKick: "frk",
  dribbling: "dri",
  balance: "bal",
  agility: "agi",
  reactions: "rea",
  ballControl: "bac",
  marking: "mrk",
  standingTackle: "stt",
  slidingTackle: "slt",
  interceptions: "awr",
  heading: "hea",
  strength: "str",
  aggression: "agg",
  jumping: "jmp",
  stamina: "sta",
  gkDiving: "gkd",
  gkPositioning: "gkp",
  gkHandling: "han",
  gkReflexes: "ref",
  gkKicking: "gkk",
};

const canonicalProgramByKey = new Map<string, string>();
for (const entry of RENDERZ_PROGRAM_CATALOG) {
  const canonical = entry.aliases[0];
  if (!canonical) continue;
  const programId = canonical.startsWith("PROGRAM_")
    ? canonical
    : `PROGRAM_${canonical}`;
  for (const alias of entry.aliases) {
    const key = normalizeProgramKey(alias);
    if (key && !canonicalProgramByKey.has(key)) {
      canonicalProgramByKey.set(key, programId);
    }
  }
}

export type FcmhubParsedCard = {
  player: Player;
  assets: PlayerAssetRow[];
  eventProgramId?: string;
  skillTreeId?: string;
  footballerId?: string;
};

export type FcmhubProgramTile = {
  slug: string;
  programId: string;
  name: string;
  cards: number;
  bestOvr?: number;
  season?: number;
  latest?: boolean;
  logoUrl?: string;
};

export type FcmhubPlayersPage = {
  cards: FcmhubParsedCard[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  programDetail?: FcmhubProgramTile;
};

export type FcmhubProgramsPage = {
  tiles: FcmhubProgramTile[];
  page: number;
  total: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function slugKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toFcmhubMediaUrl(rawPath: unknown): string | undefined {
  const path = asString(rawPath);
  if (!path) return undefined;
  if (path.startsWith("https://")) return path;
  if (path.startsWith("/")) return `${FCMHUB_VN_ORIGIN}${path}`;
  return undefined;
}

export function fcmhubProgramSlugToId(
  rawSlug: string | undefined,
): string | undefined {
  const slug = asString(rawSlug);
  if (!slug) return undefined;
  const cleaned = slug
    .replace(/^PROGRAM_/i, "")
    .replace(/-/g, "_")
    .replace(/[^A-Za-z0-9_]/g, "")
    .toUpperCase();
  if (!cleaned) return undefined;
  return (
    canonicalProgramByKey.get(normalizeProgramKey(cleaned)) ??
    `PROGRAM_${cleaned}`
  );
}

function programIdFromBackgroundPath(bgPath: unknown): string | undefined {
  const path = asString(bgPath);
  if (!path) return undefined;
  const file = path.split("/").pop() ?? "";
  // e.g. "fmv-vtf26-1008.bbc231e7a5.png", "ww27-icon.cf94f7ce94.png", "ss27-1224.691cb85c54.png"
  const match = file.match(/^(?:fmv-)?([a-z0-9_]+?)(?:-(?:icon|hero|live|base|\d+)|\.)/i);
  if (!match?.[1]) return undefined;
  const token = match[1];
  if (token.length < 3) return undefined;
  const resolved = fcmhubProgramSlugToId(token);
  return resolved && !isCrossEventProgram(resolved) ? resolved : undefined;
}

function formatFoot(raw: unknown): string | undefined {
  const text = asString(raw)?.toLowerCase();
  if (!text) return undefined;
  if (text === "left" || text === "common_left") return "Common_Left";
  if (text === "right" || text === "common_right") return "Common_Right";
  return asString(raw);
}

function formatStars(raw: unknown): string | undefined {
  const num = asNumber(raw);
  if (num !== undefined && Number.isInteger(num) && num >= 1 && num <= 5) {
    return `(${num}) ${"★".repeat(num)}`;
  }
  return asString(raw);
}

function formatWorkRatePart(raw: string | undefined): string | undefined {
  const lower = raw?.trim().toLowerCase();
  if (!lower) return undefined;
  if (lower === "high") return "PlayerInfo_WorkRate_High";
  if (lower === "medium" || lower === "med") return "PlayerInfo_WorkRate_Med";
  if (lower === "low") return "PlayerInfo_WorkRate_Low";
  return raw?.trim();
}

function formatBirthDate(raw: unknown): string | undefined {
  const text = asString(raw);
  if (!text) return undefined;
  const match = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!match) return text;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthName = MONTHS_EN[month - 1];
  if (!monthName || day < 1 || day > 31) return text;
  return `${day} ${monthName} ${year}`;
}

function normalizeHexColor(value: unknown): string | undefined {
  const text = asString(value);
  return text && HEX_COLOR.test(text) ? text.toUpperCase() : undefined;
}

function resolveNames(raw: Record<string, unknown>): {
  name: string;
  cardName?: string;
  firstName?: string;
  lastName?: string;
} {
  const cardName = asString(raw.name);
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.filter(
        (item): item is string => typeof item === "string" && item.trim().length > 0,
      )
    : [];
  // FCMHub puts the full legal name first in `aliases` (e.g. ["Thibaut Courtois", "Courtois"]).
  const fullName =
    aliases.find(
      (alias) =>
        alias.trim().toLowerCase() !== cardName?.toLowerCase() &&
        !/^[A-Z]\.\s/.test(alias.trim()),
    )?.trim() ??
    aliases[0]?.trim() ??
    cardName ??
    "Player";

  const parts = fullName.split(/\s+/).filter(Boolean);
  let firstName: string | undefined;
  let lastName: string | undefined;
  if (parts.length >= 2) {
    firstName = parts[0];
    lastName = parts.slice(1).join(" ");
  } else {
    lastName = cardName ?? fullName;
  }

  return {
    name: fullName,
    cardName: cardName ?? fullName,
    firstName,
    lastName,
  };
}

function parseStats(
  rawStats: unknown,
  rawAttrs: unknown,
  position: string | undefined,
): { stats: PlayerStat[]; totalStats?: number } {
  const statsObj = isRecord(rawStats) ? rawStats : {};
  const attrsObj = isRecord(rawAttrs) ? rawAttrs : {};
  const isGk = position?.toUpperCase() === "GK";

  const out: PlayerStat[] = [];
  const push = (key: string, value: unknown) => {
    const num = asNumber(value);
    if (num !== undefined) {
      out.push({ key, value: Math.round(num) });
    }
  };

  if (isGk) {
    // FCMHub's top-level `stats` holds outfield PAC/SHO/PAS/DRI/DEF/PHY even for GKs;
    // RenderZ/our UI uses avg1..avg5 = GK Diving/Positioning/Handling/Reflexes/Kicking, avg6 = PHY.
    push("avg1", attrsObj.gkDiving ?? statsObj.DIV ?? statsObj.PAC);
    push("avg2", attrsObj.gkPositioning ?? statsObj.POS ?? statsObj.SHO);
    push("avg3", attrsObj.gkHandling ?? statsObj.HAN ?? statsObj.PAS);
    push("avg4", attrsObj.gkReflexes ?? statsObj.REF ?? statsObj.DRI);
    push("avg5", attrsObj.gkKicking ?? statsObj.KIC ?? statsObj.DEF);
    push("avg6", statsObj.PHY);
  } else {
    push("avg1", statsObj.PAC);
    push("avg2", statsObj.SHO);
    push("avg3", statsObj.PAS);
    push("avg4", statsObj.DRI);
    push("avg5", statsObj.DEF);
    push("avg6", statsObj.PHY);
  }

  let detailedSum = 0;
  let detailedCount = 0;
  for (const [fcmKey, statKey] of Object.entries(ATTRIBUTE_TO_STAT_KEY)) {
    const num = asNumber(attrsObj[fcmKey]);
    if (num === undefined) continue;
    const rounded = Math.round(num);
    out.push({ key: statKey, value: rounded });
    if (statKey !== "sta") {
      detailedSum += rounded;
      detailedCount += 1;
    }
  }

  return {
    stats: out,
    totalStats: detailedCount > 0 ? detailedSum : undefined,
  };
}

function parsePlayStyles(
  playerId: string,
  rawDetails: unknown,
  rawNames: unknown,
  fetchedAt: number,
): { playStyles: PlayStyle[]; assets: PlayerAssetRow[] } {
  const playStyles: PlayStyle[] = [];
  const assets: PlayerAssetRow[] = [];
  const seenIds = new Set<string>();

  const pushAsset = (kind: PlayerImageKind | undefined, url: string | undefined) => {
    if (!kind || !url) return;
    assets.push({
      playerId: parsePlayerId(playerId),
      kind: playerImageKindSchema.parse(kind),
      upstreamUrl: url,
      fetchedAt,
    });
  };

  if (Array.isArray(rawDetails) && rawDetails.length > 0) {
    for (const item of rawDetails) {
      if (!isRecord(item)) continue;
      const rawId = asString(item.id);
      const rawName = asString(item.name);
      const lookupKey = slugKey(rawId ?? rawName ?? "");
      if (!lookupKey) continue;

      const canonical = CANONICAL_PLAYSTYLE_BY_KEY[lookupKey];
      const id = canonical?.id ?? `fcmhub_${lookupKey.replace(/-/g, "_")}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const level = asNumber(item.nativeLevel);
      const description = asString(item.description)?.split("\n")[0]?.trim();
      playStyles.push({
        id,
        key: canonical?.key,
        name: canonical?.name ?? rawName,
        level: level !== undefined ? Math.trunc(level) : undefined,
        description: description || undefined,
      });

      const iconUrl = toFcmhubMediaUrl(item.icon);
      pushAsset(playStyleImageKind(id, level), iconUrl);
    }
  } else if (Array.isArray(rawNames)) {
    for (const rawName of rawNames) {
      const name = asString(rawName);
      if (!name) continue;
      const lookupKey = slugKey(name);
      const canonical = CANONICAL_PLAYSTYLE_BY_KEY[lookupKey];
      const id = canonical?.id ?? `fcmhub_${lookupKey.replace(/-/g, "_")}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      playStyles.push({
        id,
        key: canonical?.key,
        name: canonical?.name ?? name,
      });
    }
  }

  return {
    playStyles: sortPlayStylesByLevelDesc(playStyles),
    assets,
  };
}

function parseTraits(
  playerId: string,
  rawDetails: unknown,
  rawNames: unknown,
  fetchedAt: number,
): { traits: PlayerTrait[]; assets: PlayerAssetRow[] } {
  const traits: PlayerTrait[] = [];
  const assets: PlayerAssetRow[] = [];
  const seenIds = new Set<string>();

  const pushAsset = (kind: PlayerImageKind | undefined, url: string | undefined) => {
    if (!kind || !url) return;
    assets.push({
      playerId: parsePlayerId(playerId),
      kind: playerImageKindSchema.parse(kind),
      upstreamUrl: url,
      fetchedAt,
    });
  };

  if (Array.isArray(rawDetails) && rawDetails.length > 0) {
    for (const item of rawDetails) {
      if (!isRecord(item)) continue;
      const rawId = asString(item.id);
      const rawName = asString(item.name);
      const lookupKey = slugKey(rawId ?? rawName ?? "");
      if (!lookupKey) continue;

      const canonical = CANONICAL_TRAIT_BY_KEY[lookupKey];
      const id = canonical?.id ?? `fcmhub_${lookupKey.replace(/-/g, "_")}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      traits.push({
        id,
        key: canonical?.key,
        name: canonical?.name ?? rawName,
      });
      pushAsset(traitImageKind(id), toFcmhubMediaUrl(item.icon));
    }
  } else if (Array.isArray(rawNames)) {
    for (const rawName of rawNames) {
      const name = asString(rawName);
      if (!name) continue;
      const lookupKey = slugKey(name);
      const canonical = CANONICAL_TRAIT_BY_KEY[lookupKey];
      const id = canonical?.id ?? `fcmhub_${lookupKey.replace(/-/g, "_")}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      traits.push({
        id,
        key: canonical?.key,
        name: canonical?.name ?? name,
      });
    }
  }

  return { traits, assets };
}

function resolveProgramIdentity(
  raw: Record<string, unknown>,
  contextEventProgramId: string | undefined,
): {
  programId?: string;
  eventProgramId?: string;
  programName?: string;
} {
  const rawProgramId = fcmhubProgramSlugToId(asString(raw.program));
  const club = asString(raw.club);
  const league = asString(raw.league);
  const art = isRecord(raw.art) ? raw.art : undefined;
  const version = isRecord(raw.version) ? raw.version : undefined;
  const versionLabel = asString(version?.label);

  const normalizedClub = club?.trim().toLowerCase() ?? "";
  const normalizedLeague = league?.trim().toLowerCase() ?? "";

  // On FCMHub, Icons, Heroes (`club: "Hero - Mobile"`), and Classics (`club: "Classics"`)
  // all share `league: "Icons"`, so classify Hero and Classic before Icon.
  const isHero =
    rawProgramId === "PROGRAM_HEROS8" ||
    /^hero(es)?(\s+-|$)/.test(normalizedClub) ||
    /^hero(es)?(\s+-|$)/.test(normalizedLeague);
  const isClassic =
    !isHero &&
    (rawProgramId === "PROGRAM_HOFS" ||
      /^classics?(\s+-|$)/.test(normalizedClub) ||
      /^classics?(\s+-|$)/.test(normalizedLeague));
  const isIcon =
    !isHero &&
    !isClassic &&
    (rawProgramId === "PROGRAM_ICONS" ||
      normalizedClub === "icons" ||
      normalizedLeague === "icons");

  const candidateEventProgram =
    (contextEventProgramId && !isCrossEventProgram(contextEventProgramId)
      ? contextEventProgramId
      : undefined) ??
    (rawProgramId && !isCrossEventProgram(rawProgramId)
      ? rawProgramId
      : undefined) ??
    programIdFromBackgroundPath(art?.background);

  if (isIcon || isHero || isClassic) {
    const crossProgramId = isIcon
      ? "PROGRAM_ICONS"
      : isHero
        ? "PROGRAM_HEROS8"
        : "PROGRAM_HOFS";
    const suffix = isIcon
      ? "Icon Player"
      : isHero
        ? "Hero Player"
        : "Classic Player";
    const eventLabel = candidateEventProgram
      ? programEventLabel(candidateEventProgram)
      : versionLabel;
    const programName = eventLabel ? `${eventLabel} ${suffix}` : suffix;
    return {
      programId: crossProgramId,
      eventProgramId: candidateEventProgram,
      programName,
    };
  }

  const programId = candidateEventProgram ?? rawProgramId;
  const programName =
    versionLabel ?? (programId ? programEventLabel(programId) : undefined);
  return {
    programId,
    eventProgramId: undefined,
    programName,
  };
}

export function parseFcmhubCard(
  raw: Record<string, unknown>,
  options: {
    fetchedAt?: number;
    contextEventProgramId?: string;
  } = {},
): FcmhubParsedCard | null {
  const fetchedAt = options.fetchedAt ?? Date.now();
  const idStr = asString(raw.id) ?? (typeof raw.id === "number" ? String(raw.id) : undefined);
  const rating = asNumber(raw.ovr);
  if (!idStr || !/^\d+$/.test(idStr) || rating === undefined) {
    return null;
  }

  const id = parsePlayerId(idStr);
  const names = resolveNames(raw);
  const slug = asString(raw.slug) ?? slugKey(names.cardName ?? names.name);
  const position = asString(raw.position)?.toUpperCase();
  const altPositions = Array.isArray(raw.alternatePositions)
    ? raw.alternatePositions
        .filter((pos): pos is string => typeof pos === "string" && pos.trim().length > 0)
        .map((pos) => pos.trim().toUpperCase())
    : [];

  const profile = isRecord(raw.profile) ? raw.profile : {};
  const art = isRecord(raw.art) ? raw.art : {};
  const labels = isRecord(art.labels) ? art.labels : {};
  const logos = isRecord(raw.logos) ? raw.logos : {};
  const economy = isRecord(raw.economy) ? raw.economy : {};
  const purchase = isRecord(economy.purchase) ? economy.purchase : {};
  const sell = isRecord(economy.sell) ? economy.sell : {};

  const workRates = asString(raw.workRates)?.split("/") ?? [];
  const { stats, totalStats } = parseStats(raw.stats, profile.attributes, position);
  const { playStyles, assets: playStyleAssets } = parsePlayStyles(
    id,
    profile.playstyleDetails,
    raw.playstyles,
    fetchedAt,
  );
  const { traits, assets: traitAssets } = parseTraits(
    id,
    profile.traitDetails,
    raw.traits,
    fetchedAt,
  );

  const cardAssets: PlayerAssetRow[] = [];
  const pushCardAsset = (kind: PlayerImageKind, rawPath: unknown) => {
    const url = toFcmhubMediaUrl(rawPath);
    if (!url) return;
    cardAssets.push({
      playerId: id,
      kind: playerImageKindSchema.parse(kind),
      upstreamUrl: url,
      fetchedAt,
    });
  };
  pushCardAsset("card", art.player ?? raw.asset);
  pushCardAsset("background", art.background);
  pushCardAsset("flag", logos.nation);
  pushCardAsset("club", logos.club);
  pushCardAsset("league", logos.league);

  const assets = [...cardAssets, ...playStyleAssets, ...traitAssets];
  const availableImageKinds = cardAssets
    .map((asset) => asset.kind)
    .filter((kind): kind is AvailableImageKind => isPlayerCardImageKind(kind));

  const { programId, eventProgramId, programName } = resolveProgramIdentity(
    raw,
    options.contextEventProgramId,
  );

  const buyAmount = asNumber(purchase.amount);
  const sellAmount = asNumber(sell.amount);

  const player = playerSchema.parse({
    id,
    slug,
    name: names.name,
    rating: Math.round(rating),
    firstName: names.firstName,
    lastName: names.lastName,
    cardName: names.cardName,
    position,
    altPositions,
    programId,
    programName,
    clubName: asString(raw.club),
    nationName: asString(raw.nation),
    leagueName: asString(raw.league),
    auctionable:
      typeof raw.tradeable === "boolean" ? raw.tradeable : undefined,
    foot: formatFoot(raw.foot),
    weakFoot: formatStars(raw.weakFoot),
    skillMovesLevel: formatStars(raw.skillMoves),
    heightCm: asNumber(raw.height),
    weightKg: asNumber(profile.weightKg),
    workRateAtt: formatWorkRatePart(workRates[0]),
    workRateDef: formatWorkRatePart(workRates[1]),
    birthday: formatBirthDate(profile.birthDate),
    stats,
    totalStats,
    traits,
    playStyles,
    skills: [],
    relatedCardIds: [],
    starSigningsBuy:
      buyAmount !== undefined && buyAmount >= 0 ? Math.round(buyAmount) : undefined,
    starSigningsSell:
      sellAmount !== undefined && sellAmount >= 0 ? Math.round(sellAmount) : undefined,
    availableImageKinds,
    nameColor: normalizeHexColor(
      isRecord(labels.name) ? labels.name.color : undefined,
    ),
    ratingColor: normalizeHexColor(
      isRecord(labels.rating) ? labels.rating.color : undefined,
    ),
    positionColor: normalizeHexColor(
      isRecord(labels.position) ? labels.position.color : undefined,
    ),
    addedAt: fetchedAt,
    fetchedAt,
    parseVersion: CURRENT_PARSE_VERSION,
  });

  const skillTreeId =
    asString(raw.skillTree) ??
    (typeof raw.skillTree === "number" ? String(raw.skillTree) : undefined);
  const footballerId =
    asString(raw.playerId) ??
    (typeof raw.playerId === "number" ? String(raw.playerId) : undefined);

  return {
    player,
    assets,
    eventProgramId,
    skillTreeId,
    footballerId,
  };
}

function parseProgramTile(raw: unknown): FcmhubProgramTile | null {
  if (!isRecord(raw)) return null;
  const slug = asString(raw.id);
  const programId = fcmhubProgramSlugToId(slug);
  if (!slug || !programId) return null;
  return {
    slug,
    programId,
    name: asString(raw.name) ?? programEventLabel(programId),
    cards: asNumber(raw.cards) ?? 0,
    bestOvr: asNumber(raw.bestOvr),
    season: asNumber(raw.season),
    latest: typeof raw.latest === "boolean" ? raw.latest : undefined,
    logoUrl: toFcmhubMediaUrl(raw.logo),
  };
}

export function parseFcmhubPlayersHtml(
  html: string,
  options: { fetchedAt?: number; contextEventProgramId?: string } = {},
): FcmhubPlayersPage {
  const loaderData = extractFcmhubLoaderData(html);
  if (!loaderData) {
    throw new Error("Could not find loaderData in FCMHub players response.");
  }

  for (const routeValue of Object.values(loaderData)) {
    if (!isRecord(routeValue) || !isRecord(routeValue.result)) continue;
    const result = routeValue.result;
    if (!Array.isArray(result.items)) continue;

    const programDetail = parseProgramTile(routeValue.detail) ?? undefined;
    const contextEventProgramId =
      options.contextEventProgramId ??
      (programDetail && !isCrossEventProgram(programDetail.programId)
        ? programDetail.programId
        : undefined);

    const cards: FcmhubParsedCard[] = [];
    for (const item of result.items) {
      if (!isRecord(item)) continue;
      const parsed = parseFcmhubCard(item, {
        fetchedAt: options.fetchedAt,
        contextEventProgramId,
      });
      if (parsed) {
        cards.push(parsed);
      }
    }

    const page = asNumber(result.page) ?? 1;
    const pageSize = asNumber(result.pageSize) ?? 24;
    const total = asNumber(result.total) ?? cards.length;
    const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

    return {
      cards,
      page,
      pageSize,
      total,
      totalPages,
      programDetail,
    };
  }

  throw new Error("Could not find players result in FCMHub response.");
}

export function parseFcmhubProgramsHtml(html: string): FcmhubProgramsPage {
  const loaderData = extractFcmhubLoaderData(html);
  if (!loaderData) {
    throw new Error("Could not find loaderData in FCMHub programs response.");
  }

  for (const routeValue of Object.values(loaderData)) {
    if (!isRecord(routeValue) || !Array.isArray(routeValue.tiles)) continue;
    const tiles: FcmhubProgramTile[] = [];
    for (const rawTile of routeValue.tiles) {
      const tile = parseProgramTile(rawTile);
      if (tile) {
        tiles.push(tile);
      }
    }
    const page = asNumber(routeValue.listPage) ?? 1;
    const total = asNumber(routeValue.total) ?? tiles.length;
    return { tiles, page, total };
  }

  throw new Error("Could not find program tiles in FCMHub programs response.");
}

export function parseFcmhubProgramSitemapXml(xml: string): string[] {
  const slugs: string[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<loc>\s*https:\/\/vn\.fcmhub\.com\/programs\/([^<\s/]+)\s*<\/loc>/gi)) {
    const slug = match[1]?.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
}
