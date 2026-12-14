"use client";

import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import type { HydratedDraftCard } from "@/lib/draft/catalog";
import { POOL_A_HEADLINE_PCT, POOL_B_BASE_PCT } from "@/lib/draft/engine";
import { cardDisplayName } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

function formatPct(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function formatDuration(diffMs: number, locale: string): string {
  const totalMinutes = Math.max(1, Math.floor(diffMs / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (locale === "vi") {
    if (days > 0) return `${days} ngày ${hours} giờ`;
    if (hours > 0) return `${hours} giờ ${minutes} phút`;
    return `${minutes} phút`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function DraftIndexGrid({
  drafts,
  nowMs,
}: {
  drafts: readonly HydratedDraftCard[];
  nowMs: number;
}) {
  const { locale, m } = usePreferences();
  const activeCount = drafts.filter((d) => d.status === "active").length;
  const upcomingCount = drafts.filter((d) => d.status === "upcoming").length;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:gap-6 sm:py-8">
      {/* Page Header */}
      <header className="flex flex-col gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight uppercase sm:text-3xl">
            {m.draftIndexTitle}
          </h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            {m.draftIndexSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="bg-card inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
            <span className="tabular-nums">{m.draftActiveCount(activeCount)}</span>
          </span>
          <span className="bg-card inline-flex items-center gap-1.5 rounded-full border px-3 py-1">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />
            <span className="tabular-nums">{m.draftUpcomingCount(upcomingCount)}</span>
          </span>
        </div>
      </header>

      {/* Unified Grid (Active + Upcoming merged, sorted furthest-future-first) */}
      {drafts.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-12 text-center">
          <p className="text-muted-foreground text-sm">{m.draftEmptyList}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {drafts.map((draft, index) => {
            const title = locale === "vi" ? draft.titleVi : draft.titleEn;
            const isUpcoming = draft.status === "upcoming";
            const targetMs = isUpcoming
              ? Date.parse(draft.startsAt)
              : Date.parse(draft.endsAt);
            const duration = formatDuration(Math.max(0, targetMs - nowMs), locale);
            const timeLabel = isUpcoming
              ? m.draftStartsIn(duration)
              : m.draftEndsIn(duration);

            // Center the top-rated card when 3 featured Pool A cards exist
            const featured = draft.featuredPlayers;
            const ordered =
              featured.length === 3
                ? [featured[1]!, featured[0]!, featured[2]!]
                : featured;

            return (
              <li key={draft.slug}>
                <Link
                  href={`/drafts/${draft.slug}`}
                  className="bg-card group relative flex h-full flex-col justify-between gap-4 overflow-hidden rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-amber-500/50 hover:shadow-md sm:p-5"
                >
                  {/* Subtle ambient glow */}
                  <div
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute -top-16 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full blur-3xl transition-opacity group-hover:opacity-100",
                      isUpcoming
                        ? "bg-amber-500/10 opacity-60"
                        : "bg-emerald-500/10 opacity-70",
                    )}
                  />

                  {/* Top status row */}
                  <div className="relative flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] uppercase",
                        isUpcoming
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          isUpcoming ? "bg-amber-500" : "bg-emerald-500",
                        )}
                        aria-hidden
                      />
                      {isUpcoming ? m.draftStatusUpcoming : m.draftStatusActive}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {draft.isNew ? (
                        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                          {m.draftBadgeNew}
                        </span>
                      ) : null}
                      {draft.programLogo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={draft.programLogo}
                          alt=""
                          className="h-6 w-auto object-contain"
                        />
                      ) : null}
                    </div>
                  </div>

                  {/* Featured Pool A Cards Preview */}
                  <div className="relative flex items-end justify-center gap-1.5 py-2">
                    {ordered.map((player, cardIdx) => {
                      const isCenter = ordered.length === 3 && cardIdx === 1;
                      return (
                        <div
                          key={player.id}
                          className={cn(
                            "transition-transform duration-200",
                            isCenter
                              ? "z-10 w-[104px] -translate-y-1.5 group-hover:-translate-y-2.5 sm:w-[112px]"
                              : "w-[84px] opacity-90 sm:w-[90px]",
                          )}
                        >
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
                            size={112}
                            priority={index < 3 && isCenter}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Title + Odds Pills + Footer */}
                  <div className="relative flex flex-col gap-3">
                    <div className="flex flex-col items-center gap-2 text-center">
                      <h2 className="font-heading text-lg leading-tight font-bold tracking-tight uppercase">
                        {title}
                      </h2>
                      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-semibold tracking-wide uppercase tabular-nums">
                        <span className="rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                          {m.draftPoolLabel("A")} {formatPct(POOL_A_HEADLINE_PCT, locale)}
                        </span>
                        <span className="rounded-md border border-violet-500/35 bg-violet-500/12 px-2 py-0.5 text-violet-700 dark:text-violet-300">
                          {m.draftPoolLabel("B")} {formatPct(POOL_B_BASE_PCT, locale)}
                        </span>
                        <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                          {m.draftTradeableBadge(draft.tradeablePct)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t pt-3">
                      <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 text-xs tabular-nums">
                        <Clock className="size-3.5 shrink-0" />
                        <span className="truncate">{timeLabel}</span>
                      </span>

                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 shadow-xs transition group-hover:brightness-105">
                        <span>{m.draftOddsAndSim}</span>
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
