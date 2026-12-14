"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Info, Layers, RotateCcw, Sparkles, X } from "lucide-react";
import { DraftCardTile } from "@/components/draft/draft-card-tile";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import type { DraftNavOption } from "@/lib/draft/catalog";
import {
  POOL_A_HEADLINE_PCT,
  POOL_B_BASE_PCT,
  POOL_C_HEADLINE_PCT,
  bestPullInBatch,
  poolARemaining,
  poolBRemaining,
  type DraftConfig,
  type DraftPull,
  type DraftSimulationState,
} from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

function formatPct(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function DraftFullscreenModal({
  open,
  config,
  programLogo,
  playersById,
  drafts,
  state,
  lastBatch,
  onDraw,
  onReset,
  onClose,
}: {
  open: boolean;
  config: DraftConfig;
  programLogo?: string;
  playersById: Record<string, PlayerSummary>;
  drafts: readonly DraftNavOption[];
  state: DraftSimulationState;
  lastBatch: readonly DraftPull[];
  onDraw: (count: 1 | 10) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const { locale, m } = usePreferences();
  const [oddsOpen, setOddsOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const title = locale === "vi" ? config.titleVi : config.titleEn;
  const featured = config.poolA.slice(0, 3);
  // Place top-rated card in the center when 3 featured cards are shown.
  const orderedFeatured =
    featured.length === 3 ? [featured[1]!, featured[0]!, featured[2]!] : featured;
  const best = bestPullInBatch(lastBatch);
  const bestPlayer = best?.playerId ? playersById[best.playerId] : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-zinc-950 text-zinc-50"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-zinc-950/90 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          {programLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={programLogo}
              alt=""
              className="size-8 shrink-0 object-contain"
            />
          ) : null}
          <h2 className="font-heading truncate text-base font-bold tracking-tight uppercase sm:text-lg">
            {title}
          </h2>
          <button
            type="button"
            aria-label={m.draftOddsTitle}
            aria-expanded={oddsOpen}
            onClick={() => setOddsOpen((prev) => !prev)}
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <Info className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-1.5 md:flex">
            {drafts.map((item) => {
              const active = item.slug === config.slug;
              return (
                <Link
                  key={item.slug}
                  href={`/drafts/${item.slug}`}
                  onClick={onClose}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                    active
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                      : "border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10",
                  )}
                >
                  <span>{locale === "vi" ? item.titleVi : item.titleEn}</span>
                </Link>
              );
            })}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={m.draftExitFullscreen}
            onClick={onClose}
            className="size-9 border-white/15 bg-white/5 text-white hover:bg-white/15 hover:text-white"
          >
            <X className="size-4" />
          </Button>
        </div>
      </header>

      {/* Odds Info Popover */}
      {oddsOpen ? (
        <div className="mx-auto mt-3 w-full max-w-xl px-4">
          <div className="rounded-xl border border-white/15 bg-zinc-900/95 p-4 text-xs shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-heading text-sm font-semibold uppercase">
                {m.draftOddsTitle}
              </span>
              <button
                type="button"
                onClick={() => setOddsOpen(false)}
                className="cursor-pointer text-zinc-400 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-2.5">
                <p className="font-bold text-amber-300">
                  {m.draftPoolLabel("A")} · {formatPct(POOL_A_HEADLINE_PCT, locale)}
                </p>
                <p className="mt-0.5 text-zinc-300">{m.draftPoolAGuaranteeRule}</p>
                <ul className="mt-2 space-y-0.5 text-zinc-200 tabular-nums">
                  {config.poolA.map((entry) => {
                    const p = playersById[entry.playerId];
                    return (
                      <li key={entry.playerId} className="flex justify-between gap-2">
                        <span className="truncate">{p ? cardDisplayName(p) : entry.playerId}</span>
                        <span>{formatPct(entry.displayOddsPct, locale)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="rounded-lg border border-violet-400/30 bg-violet-500/10 p-2.5">
                <p className="font-bold text-violet-300">
                  {m.draftPoolLabel("B")} · {formatPct(POOL_B_BASE_PCT, locale)}
                </p>
                <p className="mt-0.5 text-zinc-300">{m.draftPoolBGuaranteeRule}</p>
                <ul className="mt-2 space-y-0.5 text-zinc-200 tabular-nums">
                  {config.poolB.map((tier) => (
                    <li key={tier.ovr} className="flex justify-between gap-2">
                      <span>{tier.ovr} OVR</span>
                      <span>{formatPct(tier.tierOddsPct, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-2.5">
                <p className="font-bold text-sky-300">
                  {m.draftPoolLabel("C")} · {formatPct(POOL_C_HEADLINE_PCT, locale)}
                </p>
                <ul className="mt-2 space-y-0.5 text-zinc-200 tabular-nums">
                  {config.poolC.map((bucket) => (
                    <li key={bucket.ovr} className="flex justify-between gap-2">
                      <span>{bucket.ovr} OVR</span>
                      <span>{formatPct(bucket.displayOddsPct, locale)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Stage */}
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-6">
        {lastBatch.length === 0 ? (
          <div className="flex w-full flex-col items-center gap-5 text-center">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-amber-300 uppercase">
                {m.draftPoolLabel("A")} · {formatPct(POOL_A_HEADLINE_PCT, locale)}
              </p>
              <p className="mt-1 text-sm text-zinc-400">{m.draftPoolACtaHint}</p>
            </div>
            <div className="grid w-full max-w-2xl grid-cols-3 items-end gap-2.5 sm:gap-5">
              {orderedFeatured.map((entry, idx) => {
                const player = playersById[entry.playerId];
                if (!player) return null;
                const center = orderedFeatured.length === 3 && idx === 1;
                return (
                  <div
                    key={entry.playerId}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-2xl border p-2.5 transition sm:p-4",
                      center
                        ? "border-amber-400/70 bg-gradient-to-b from-amber-500/20 to-zinc-900/90 shadow-[0_0_40px_-10px_rgba(245,158,11,0.6)] sm:-translate-y-2"
                        : "border-white/15 bg-zinc-900/70",
                    )}
                  >
                    <div className="w-full max-w-[160px]">
                      <PlayerCardArt
                        id={player.id}
                        kinds={player.availableImageKinds}
                        rating={player.rating}
                        position={player.position}
                        auctionable={player.auctionable}
                        displayName={cardDisplayName(player)}
                        playStyles={player.playStyles}
                        nameColor={player.nameColor}
                        ratingColor={player.ratingColor}
                        positionColor={player.positionColor}
                        size={160}
                      />
                    </div>
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
                      {formatPct(entry.displayOddsPct, locale)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : lastBatch.length === 1 ? (
          <div className="flex flex-col items-center gap-4">
            <p className="text-xs font-semibold tracking-wider text-zinc-400 uppercase tabular-nums">
              {m.draftDrawNumber(lastBatch[0]!.drawNumber)}
            </p>
            <div className="w-48 sm:w-56">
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
                size={180}
              />
            </div>
          </div>
        ) : (
          <div className="flex w-full flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold tracking-wider text-amber-300 uppercase">
                {m.draftTenDrawsHeading}
              </span>
              {best ? (
                <span className="text-zinc-300">
                  {m.draftBestLabel(
                    bestPlayer
                      ? `${cardDisplayName(bestPlayer)} (${bestPlayer.rating})`
                      : m.draftGenericPlayerOvr(best.ovr),
                  )}
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {lastBatch.map((pull) => (
                <DraftCardTile
                  key={pull.drawNumber}
                  pool={pull.pool}
                  ovr={pull.ovr}
                  player={pull.playerId ? playersById[pull.playerId] : undefined}
                  guaranteed={pull.guaranteed}
                  highlight={pull.pool === "A"}
                  compact
                  size={120}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sticky Controls */}
      <footer className="sticky bottom-0 z-20 border-t border-white/10 bg-zinc-950/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              type="button"
              onClick={() => onDraw(1)}
              className="h-11 min-w-0 flex-1 gap-2 bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 font-semibold text-zinc-950 hover:opacity-95 sm:flex-initial sm:px-6"
            >
              <Sparkles className="size-4" />
              <span>{m.draftDrawOneShort}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onDraw(10)}
              className="h-11 min-w-0 flex-1 gap-2 border-amber-400/50 bg-amber-400/10 font-semibold text-amber-200 hover:bg-amber-400/20 hover:text-amber-100 sm:flex-initial sm:px-6"
            >
              <Layers className="size-4" />
              <span>{m.draftDrawTenShort}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={state.totalDraws === 0}
              aria-label={m.draftReset}
              onClick={onReset}
              className="size-11 shrink-0 border-white/15 bg-white/5 text-white hover:bg-white/15 hover:text-white"
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums sm:justify-end">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-violet-200">
              <b className="text-violet-300">B</b>
              <span>{m.draftPoolBGuaranteeIn(poolBRemaining(state))}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-1 text-amber-200">
              <b className="text-amber-300">A</b>
              <span>{m.draftPoolAGuaranteeIn(poolARemaining(state))}</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
