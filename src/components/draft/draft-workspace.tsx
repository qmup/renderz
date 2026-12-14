"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Maximize2,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";
import { DraftCardTile, DraftMiniThumb } from "@/components/draft/draft-card-tile";
import { DraftFullscreenModal } from "@/components/draft/draft-fullscreen-modal";
import { DraftOddsSidebar } from "@/components/draft/draft-odds-sidebar";
import { DraftPoolTabs } from "@/components/draft/draft-pool-tabs";
import { DraftWalkoutModal } from "@/components/draft/draft-walkout-modal";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { HydratedDraft } from "@/lib/draft/catalog";
import {
  POOL_A_HEADLINE_PCT,
  POOL_A_PITY_CAP,
  bestPullInBatch,
  createInitialDraftState,
  poolAHazardRate,
  poolARemaining,
  poolBRemaining,
  simulateBatch,
  sortKeptPulls,
  type DraftPull,
  type DraftSimulationState,
} from "@/lib/draft/engine";
import { clearDraftState, loadDraftState, saveDraftState } from "@/lib/draft/storage";
import { cardDisplayName } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

const DRAFT_STORE_EVENT = "fcvn-draft-state-changed";
const INITIAL_SERVER_STATE = createInitialDraftState();
const snapshotCache = new Map<string, DraftSimulationState>();

function getCachedSnapshot(slug: string): DraftSimulationState {
  if (typeof window === "undefined") {
    return INITIAL_SERVER_STATE;
  }
  const existing = snapshotCache.get(slug);
  if (existing) {
    return existing;
  }
  const loaded = loadDraftState(slug);
  snapshotCache.set(slug, loaded);
  return loaded;
}

function writeSnapshot(slug: string, next: DraftSimulationState): void {
  snapshotCache.set(slug, next);
  saveDraftState(slug, next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DRAFT_STORE_EVENT));
  }
}

function resetSnapshot(slug: string): void {
  const initial = createInitialDraftState();
  snapshotCache.set(slug, initial);
  clearDraftState(slug);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DRAFT_STORE_EVENT));
  }
}

function subscribeDraftStore(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = () => {
    snapshotCache.clear();
    callback();
  };
  window.addEventListener(DRAFT_STORE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DRAFT_STORE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

function formatPct(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function DraftWorkspace({ draft }: { draft: HydratedDraft }) {
  const { locale, m } = usePreferences();
  const { config, programLogo, playersById, drafts } = draft;

  const state = useSyncExternalStore(
    subscribeDraftStore,
    () => getCachedSnapshot(config.slug),
    () => INITIAL_SERVER_STATE,
  );

  const [lastBatch, setLastBatch] = useState<DraftPull[]>([]);
  const [walkoutPull, setWalkoutPull] = useState<DraftPull | null>(null);
  const [fastMode, setFastMode] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  const ovrByPlayerId = useMemo(() => {
    const map = new Map<string, number>();
    for (const [id, player] of Object.entries(playersById)) {
      map.set(id, player.rating);
    }
    return map;
  }, [playersById]);

  const handleDraw = (count: 1 | 10) => {
    const { pulls, nextState } = simulateBatch(config, state, count, ovrByPlayerId);
    writeSnapshot(config.slug, nextState);
    setLastBatch(pulls);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!fastMode && !prefersReduced) {
      const best = bestPullInBatch(pulls);
      if (best) {
        setWalkoutPull(best);
      }
    }
  };

  const handleReset = () => {
    resetSnapshot(config.slug);
    setLastBatch([]);
    setWalkoutPull(null);
    setHistoryExpanded(false);
  };

  const title = locale === "vi" ? config.titleVi : config.titleEn;
  const isUpcoming = draft.status === "upcoming";
  const statusLabel = isUpcoming ? m.draftStatusUpcoming : m.draftStatusActive;

  const featured = config.poolA.slice(0, 3);
  const orderedFeatured =
    featured.length === 3 ? [featured[1]!, featured[0]!, featured[2]!] : featured;

  const keptPulls = useMemo(() => sortKeptPulls(state.history), [state.history]);
  const topKept = keptPulls.slice(0, 6);
  const extraKeptCount = Math.max(0, state.history.length - topKept.length);
  const chronologicalDesc = useMemo(
    () => [...state.history].reverse(),
    [state.history],
  );

  const pityARem = poolARemaining(state);
  const pityBRem = poolBRemaining(state);
  const pityAPct = Math.min(100, (state.pityACount / POOL_A_PITY_CAP) * 100);
  const nextPoolARatePct = poolAHazardRate(state.pityACount + 1) * 100;

  const bestInBatch = bestPullInBatch(lastBatch);
  const bestInBatchPlayer = bestInBatch?.playerId
    ? playersById[bestInBatch.playerId]
    : undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:gap-6 sm:py-7">
      {/* Back to Drafts + Quick Draft Switcher */}
      <div className="flex flex-col gap-3">
        <Link
          href="/drafts"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 self-start text-xs font-medium transition"
        >
          <ArrowLeft className="size-3.5" />
          <span>{m.draftAllDraftsLink}</span>
        </Link>

        <nav
          aria-label={m.draftsTitle}
          className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        >
          {drafts.map((item) => {
            const active = item.slug === config.slug;
            const itemTitle = locale === "vi" ? item.titleVi : item.titleEn;
            const itemUpcoming = item.status === "upcoming";
            return (
              <Link
                key={item.slug}
                href={`/drafts/${item.slug}`}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition",
                  active
                    ? "border-amber-500/60 bg-amber-500/15 text-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {item.programLogo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.programLogo}
                    alt=""
                    className="size-4 shrink-0 object-contain"
                  />
                ) : null}
                <span className="whitespace-nowrap">{itemTitle}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    itemUpcoming
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                  )}
                >
                  {item.isNew
                    ? m.draftBadgeNew
                    : itemUpcoming
                      ? m.draftStatusUpcoming
                      : m.draftStatusActive}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Hero Banner */}
      <header className="bg-card relative overflow-hidden rounded-2xl border p-4 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-amber-500/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {programLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={programLogo}
                  alt=""
                  className="h-7 w-auto object-contain"
                />
              ) : null}
              <Badge
                className={cn(
                  isUpcoming
                    ? "bg-amber-500/15 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    : "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300",
                )}
              >
                {statusLabel}
              </Badge>
              {config.isNew ? (
                <Badge variant="secondary">{m.draftBadgeNew}</Badge>
              ) : null}
              <Badge variant="outline">
                {m.draftTradeableBadge(config.tradeablePct)}
              </Badge>
            </div>
            <h1 className="font-heading text-2xl font-bold tracking-tight uppercase sm:text-3xl">
              {title}
            </h1>
            <p className="text-muted-foreground text-xs sm:text-sm">
              {m.draftPoolsMeta(3)} · {m.draftPoolAGuaranteeRule} ·{" "}
              {m.draftPoolBGuaranteeRule}
            </p>
          </div>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {/* Left: Simulator Stage Card */}
        <section
          id="simulator"
          className="bg-card flex min-w-0 flex-col gap-4 rounded-2xl border p-3.5 sm:gap-5 sm:p-6"
        >
          {/* Top Utility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
              <Check className="size-3.5" />
              {m.draftJustForFun}
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant={fastMode ? "secondary" : "outline"}
                size="sm"
                aria-pressed={fastMode}
                title={m.draftFastModeTitle}
                onClick={() => setFastMode((prev) => !prev)}
                className="h-8 gap-1.5 px-2.5 text-xs"
              >
                <Zap className={cn("size-3.5", fastMode && "text-amber-500")} />
                <span>{m.draftFastMode}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFullscreenOpen(true)}
                className="h-8 gap-1.5 px-2.5 text-xs"
              >
                <Maximize2 className="size-3.5" />
                <span>{m.draftFullscreen}</span>
              </Button>
            </div>
          </div>

          {/* Stage Display */}
          <div className="flex min-h-[240px] flex-col items-center justify-center sm:min-h-[290px]">
            {lastBatch.length === 0 ? (
              <div className="flex w-full flex-col items-center gap-4 text-center">
                <div>
                  <p className="font-heading text-lg font-bold tracking-wide uppercase sm:text-xl">
                    {m.draftPoolLabel("A")} · {formatPct(POOL_A_HEADLINE_PCT, locale)}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
                    {m.draftPoolACtaHint}
                  </p>
                </div>
                <div className="grid w-full max-w-lg grid-cols-3 items-end gap-2 sm:gap-4">
                  {orderedFeatured.map((entry, idx) => {
                    const player = playersById[entry.playerId];
                    if (!player) return null;
                    const center = orderedFeatured.length === 3 && idx === 1;
                    return (
                      <div
                        key={entry.playerId}
                        className={cn(center && "sm:-translate-y-2")}
                      >
                        <DraftCardTile
                          pool="A"
                          ovr={player.rating}
                          player={player}
                          highlight={center}
                          compact
                          size={140}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : lastBatch.length === 1 ? (
              <div className="flex w-full flex-col items-center gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground font-semibold tracking-wider uppercase tabular-nums">
                    {m.draftDrawNumber(lastBatch[0]!.drawNumber)}
                  </span>
                  <span className="text-foreground font-semibold">
                    {lastBatch[0]!.playerId && playersById[lastBatch[0]!.playerId]
                      ? cardDisplayName(playersById[lastBatch[0]!.playerId]!)
                      : m.draftGenericPlayerOvr(lastBatch[0]!.ovr)}
                  </span>
                </div>
                <div className="w-44 sm:w-52">
                  <DraftCardTile
                    pool={lastBatch[0]!.pool}
                    ovr={lastBatch[0]!.ovr}
                    player={
                      lastBatch[0]!.playerId
                        ? playersById[lastBatch[0]!.playerId]
                        : undefined
                    }
                    guaranteed={lastBatch[0]!.guaranteed}
                    highlight={lastBatch[0]!.pool === "A"}
                    size={168}
                  />
                </div>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-heading font-bold tracking-wider uppercase">
                    {m.draftTenDrawsHeading}
                  </span>
                  {bestInBatch ? (
                    <span className="text-muted-foreground">
                      {m.draftBestLabel(
                        bestInBatchPlayer
                          ? `${cardDisplayName(bestInBatchPlayer)} (${bestInBatchPlayer.rating})`
                          : m.draftGenericPlayerOvr(bestInBatch.ovr),
                      )}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-2.5">
                  {lastBatch.map((pull) => (
                    <DraftCardTile
                      key={pull.drawNumber}
                      pool={pull.pool}
                      ovr={pull.ovr}
                      player={pull.playerId ? playersById[pull.playerId] : undefined}
                      guaranteed={pull.guaranteed}
                      highlight={pull.pool === "A"}
                      compact
                      size={112}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Responsive Action Bar (guaranteed zero overflow on 360px/390px mobile) */}
          <div className="flex w-full items-center gap-2">
            <Button
              type="button"
              onClick={() => handleDraw(1)}
              className="h-11 min-w-0 flex-1 gap-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-3 text-sm font-semibold text-zinc-950 shadow-sm hover:opacity-95 sm:px-5"
            >
              <Sparkles className="size-4 shrink-0" />
              <span className="truncate">{m.draftDrawOne}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDraw(10)}
              className="h-11 min-w-0 flex-1 gap-1.5 rounded-full px-3 text-sm font-semibold sm:px-5"
            >
              <Layers className="size-4 shrink-0" />
              <span className="truncate">{m.draftDrawTen}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={state.totalDraws === 0}
              aria-label={m.draftReset}
              title={m.draftReset}
              onClick={handleReset}
              className="size-11 shrink-0 rounded-full"
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>

          {/* Pity Progress Bar */}
          <div className="bg-muted/40 flex flex-col gap-2 rounded-xl border p-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
              <span className="text-muted-foreground">
                {m.draftDrawsUsed}{" "}
                <strong className="text-foreground">{state.totalDraws}</strong>
              </span>
              <span className="font-medium text-amber-600 dark:text-amber-400">
                {m.draftPoolAGuaranteeIn(pityARem)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={m.draftPoolAGuaranteeRule}
              aria-valuemin={0}
              aria-valuemax={POOL_A_PITY_CAP}
              aria-valuenow={state.pityACount}
              className="bg-muted h-2 w-full overflow-hidden rounded-full"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all duration-300"
                style={{ width: `${pityAPct}%` }}
              />
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] tabular-nums">
              <span>{m.draftPoolBGuaranteeIn(pityBRem)}</span>
              <span>
                {m.draftNextPoolARate(formatPct(nextPoolARatePct, locale))}
              </span>
            </div>
          </div>

          {/* Kept / Best Pulls Shelf + Expandable History */}
          {state.history.length > 0 ? (
            <div className="flex flex-col gap-3 border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-0.5">
                  <span className="text-muted-foreground shrink-0 text-[10px] font-bold tracking-[0.14em] uppercase">
                    {m.draftKeptLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {topKept.map((pull) => (
                      <DraftMiniThumb
                        key={pull.drawNumber}
                        pool={pull.pool}
                        ovr={pull.ovr}
                        player={
                          pull.playerId ? playersById[pull.playerId] : undefined
                        }
                      />
                    ))}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setHistoryExpanded((prev) => !prev)}
                  className="shrink-0 gap-1 text-xs tabular-nums"
                >
                  <span>
                    {historyExpanded
                      ? m.draftHideHistory
                      : extraKeptCount > 0
                        ? m.draftMoreCount(extraKeptCount)
                        : m.draftAllDraws(state.history.length)}
                  </span>
                  {historyExpanded ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </Button>
              </div>

              {historyExpanded ? (
                <div className="bg-muted/30 max-h-72 overflow-y-auto rounded-xl border p-2.5">
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {chronologicalDesc.map((pull) => {
                      const player = pull.playerId
                        ? playersById[pull.playerId]
                        : undefined;
                      const label = player
                        ? `${player.rating} ${cardDisplayName(player)}`
                        : m.draftGenericPlayerOvr(pull.ovr);
                      return (
                        <li
                          key={pull.drawNumber}
                          className="bg-card flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex size-5 shrink-0 items-center justify-center rounded text-[10px] font-bold",
                                pull.pool === "A"
                                  ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                  : pull.pool === "B"
                                    ? "bg-violet-500/20 text-violet-700 dark:text-violet-300"
                                    : "bg-muted text-muted-foreground",
                              )}
                            >
                              {pull.pool}
                            </span>
                            {player ? (
                              <Link
                                href={`/players/${player.id}`}
                                className="truncate font-medium hover:underline"
                              >
                                {label}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground truncate">
                                {label}
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                            {pull.guaranteed ? (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                {m.draftGuaranteedTag}
                              </span>
                            ) : null}
                            <span className="text-muted-foreground text-[11px]">
                              #{pull.drawNumber}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Right: Odds & Analytics Sidebar */}
        <DraftOddsSidebar
          config={config}
          poolCounts={state.poolCounts}
          totalDraws={state.totalDraws}
        />
      </div>

      {/* Full Pool Breakdown Tabs */}
      <DraftPoolTabs config={config} playersById={playersById} />

      {/* Walkout Reveal Modal (key resets stage cleanly on each new pull) */}
      <DraftWalkoutModal
        key={walkoutPull ? `${config.slug}-${walkoutPull.drawNumber}` : "idle"}
        pull={walkoutPull}
        player={walkoutPull?.playerId ? playersById[walkoutPull.playerId] : undefined}
        onClose={() => setWalkoutPull(null)}
      />

      {/* Fullscreen Immersive Mode */}
      <DraftFullscreenModal
        open={fullscreenOpen}
        config={config}
        programLogo={programLogo}
        playersById={playersById}
        drafts={drafts}
        state={state}
        lastBatch={lastBatch}
        onDraw={handleDraw}
        onReset={handleReset}
        onClose={() => setFullscreenOpen(false)}
      />
    </div>
  );
}
