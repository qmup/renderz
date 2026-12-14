import {
  POOL_A_PITY_CAP,
  POOL_B_PITY_CAP,
  createInitialDraftState,
  type DraftPull,
  type DraftSimulationState,
} from "@/lib/draft/engine";

const STORAGE_PREFIX = "fcvn-draft-sim-v1:";
const MAX_STORED_HISTORY = 500;

function storageKey(slug: string): string {
  return `${STORAGE_PREFIX}${slug}`;
}

function isValidPull(raw: unknown): raw is DraftPull {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Partial<DraftPull>;
  return (
    typeof p.drawNumber === "number" &&
    Number.isInteger(p.drawNumber) &&
    p.drawNumber > 0 &&
    (p.pool === "A" || p.pool === "B" || p.pool === "C") &&
    typeof p.ovr === "number" &&
    Number.isInteger(p.ovr) &&
    typeof p.guaranteed === "boolean" &&
    (p.playerId === undefined || typeof p.playerId === "string")
  );
}

export function loadDraftState(slug: string): DraftSimulationState {
  if (typeof window === "undefined") {
    return createInitialDraftState();
  }
  try {
    const raw = window.localStorage.getItem(storageKey(slug));
    if (!raw) return createInitialDraftState();
    const parsed = JSON.parse(raw) as Partial<DraftSimulationState>;
    const totalDraws =
      typeof parsed.totalDraws === "number" && parsed.totalDraws >= 0
        ? Math.trunc(parsed.totalDraws)
        : 0;
    const pityACount =
      typeof parsed.pityACount === "number" &&
      parsed.pityACount >= 0 &&
      parsed.pityACount < POOL_A_PITY_CAP
        ? Math.trunc(parsed.pityACount)
        : 0;
    const pityBCount =
      typeof parsed.pityBCount === "number" &&
      parsed.pityBCount >= 0 &&
      parsed.pityBCount < POOL_B_PITY_CAP
        ? Math.trunc(parsed.pityBCount)
        : 0;
    const counts = parsed.poolCounts;
    const history = Array.isArray(parsed.history)
      ? parsed.history.filter(isValidPull).slice(-MAX_STORED_HISTORY)
      : [];
    return {
      totalDraws,
      pityACount,
      pityBCount,
      poolCounts: {
        A: typeof counts?.A === "number" && counts.A >= 0 ? Math.trunc(counts.A) : 0,
        B: typeof counts?.B === "number" && counts.B >= 0 ? Math.trunc(counts.B) : 0,
        C: typeof counts?.C === "number" && counts.C >= 0 ? Math.trunc(counts.C) : 0,
      },
      history,
    };
  } catch {
    return createInitialDraftState();
  }
}

export function saveDraftState(slug: string, state: DraftSimulationState): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const compact: DraftSimulationState = {
      ...state,
      history: state.history.slice(-MAX_STORED_HISTORY),
    };
    window.localStorage.setItem(storageKey(slug), JSON.stringify(compact));
  } catch {
    // Ignore quota errors in private browsing.
  }
}

export function clearDraftState(slug: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(storageKey(slug));
  } catch {
    // Ignore storage errors.
  }
}
