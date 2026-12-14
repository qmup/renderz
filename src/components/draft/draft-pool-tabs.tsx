"use client";

import Link from "next/link";
import { useState } from "react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import {
  POOL_A_HEADLINE_PCT,
  POOL_B_BASE_PCT,
  POOL_C_HEADLINE_PCT,
  type DraftConfig,
  type DraftPoolId,
} from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

const INITIAL_TIER_VISIBLE = 12;

function formatRate(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function DraftPoolTabs({
  config,
  playersById,
}: {
  config: DraftConfig;
  playersById: Record<string, PlayerSummary>;
}) {
  const { locale, m } = usePreferences();
  const [activePool, setActivePool] = useState<DraftPoolId>("A");
  const [expandedTiers, setExpandedTiers] = useState<Record<number, boolean>>({});

  const totalPoolBCards = config.poolB.reduce(
    (sum, tier) => sum + tier.playerIds.length,
    0,
  );

  const summaryText =
    activePool === "A"
      ? m.draftPoolPerDrawSummary(
          "A",
          config.poolA.length,
          formatRate(POOL_A_HEADLINE_PCT, locale),
        )
      : activePool === "B"
        ? m.draftPoolPerDrawSummary(
            "B",
            totalPoolBCards,
            formatRate(POOL_B_BASE_PCT, locale),
          )
        : m.draftPoolCPerDrawSummary(formatRate(POOL_C_HEADLINE_PCT, locale));

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted-foreground text-[11px] font-semibold tracking-[0.14em] uppercase">
            {summaryText}
          </p>
          <h2 className="font-heading mt-0.5 text-xl font-semibold tracking-tight uppercase sm:text-2xl">
            {m.draftPoolSectionTitle(activePool)}
          </h2>
        </div>

        <div
          className="bg-muted/70 inline-grid grid-cols-3 gap-1 self-start rounded-lg p-1 sm:self-auto"
          role="tablist"
          aria-label={m.draftPoolSectionTitle(activePool)}
        >
          {(["A", "B", "C"] as const).map((pool) => (
            <button
              key={pool}
              type="button"
              role="tab"
              aria-selected={activePool === pool}
              onClick={() => setActivePool(pool)}
              className={cn(
                "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition",
                activePool === pool
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.draftPoolLabel(pool)}
            </button>
          ))}
        </div>
      </div>

      {activePool === "A" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {config.poolA.map((entry) => {
            const player = playersById[entry.playerId];
            if (!player) return null;
            const displayName = cardDisplayName(player);
            return (
              <Link
                key={entry.playerId}
                href={`/players/${player.id}`}
                className="bg-card hover:border-amber-500/60 flex flex-col items-center gap-2 rounded-xl border border-amber-500/30 p-3 text-center transition hover:-translate-y-0.5"
              >
                <div className="w-full max-w-[144px]">
                  <PlayerCardArt
                    id={player.id}
                    kinds={player.availableImageKinds}
                    rating={player.rating}
                    position={player.position}
                    auctionable={player.auctionable}
                    displayName={displayName}
                    playStyles={player.playStyles}
                    nameColor={player.nameColor}
                    ratingColor={player.ratingColor}
                    positionColor={player.positionColor}
                    size={144}
                  />
                </div>
                <div className="w-full min-w-0">
                  <p className="truncate text-xs font-semibold uppercase">
                    {displayName}
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] tabular-nums">
                    <span className="text-muted-foreground">
                      {player.position} · {player.rating}
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      {formatRate(entry.displayOddsPct, locale)}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}

      {activePool === "B" ? (
        <div className="flex flex-col gap-5">
          {config.poolB.map((tier) => {
            const perCardPct = tier.tierOddsPct / Math.max(1, tier.playerIds.length);
            const expanded = expandedTiers[tier.ovr] === true;
            const visibleIds = expanded
              ? tier.playerIds
              : tier.playerIds.slice(0, INITIAL_TIER_VISIBLE);
            const hasMore = tier.playerIds.length > INITIAL_TIER_VISIBLE;
            return (
              <div key={tier.ovr} className="bg-card rounded-2xl border p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-xs font-bold text-violet-700 tabular-nums dark:text-violet-300">
                      {m.draftTierTotal(tier.ovr, formatRate(tier.tierOddsPct, locale))}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {m.draftCardsCount(tier.playerIds.length)} ·{" "}
                      {m.draftEachCardPct(formatRate(perCardPct, locale))}
                    </span>
                  </div>
                  {hasMore ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setExpandedTiers((prev) => ({
                          ...prev,
                          [tier.ovr]: !prev[tier.ovr],
                        }))
                      }
                    >
                      {expanded
                        ? m.draftShowLess
                        : m.draftShowAll(tier.playerIds.length)}
                    </Button>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                  {visibleIds.map((playerId) => {
                    const player = playersById[playerId];
                    if (!player) return null;
                    const displayName = cardDisplayName(player);
                    return (
                      <Link
                        key={playerId}
                        href={`/players/${player.id}`}
                        className="hover:bg-muted/50 flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition"
                      >
                        <div className="w-full max-w-[108px]">
                          <PlayerCardArt
                            id={player.id}
                            kinds={player.availableImageKinds}
                            rating={player.rating}
                            position={player.position}
                            auctionable={player.auctionable}
                            displayName={displayName}
                            playStyles={player.playStyles}
                            nameColor={player.nameColor}
                            ratingColor={player.ratingColor}
                            positionColor={player.positionColor}
                            size={108}
                          />
                        </div>
                        <p className="w-full truncate text-[11px] font-semibold">
                          {displayName}
                        </p>
                        <span className="text-muted-foreground text-[10px] tabular-nums">
                          {player.position} · {formatRate(perCardPct, locale)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {activePool === "C" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {config.poolC.map((bucket) => (
            <div
              key={bucket.ovr}
              className="bg-card flex flex-col items-center justify-center gap-1.5 rounded-xl border p-4 text-center"
            >
              <span className="font-card text-3xl font-bold tabular-nums">
                {bucket.ovr}
              </span>
              <span className="text-muted-foreground text-xs">
                {m.draftGenericPlayerOvr(bucket.ovr)}
              </span>
              <span className="mt-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-700 tabular-nums dark:text-sky-300">
                {formatRate(bucket.displayOddsPct, locale)}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
