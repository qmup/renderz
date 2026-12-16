"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, CalendarClock, Flame, Timer } from "lucide-react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import type { HydratedDraftCard } from "@/lib/draft/catalog";
import { POOL_A_HEADLINE_PCT, POOL_B_BASE_PCT } from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

const ENDING_SOON_MS = 24 * 60 * 60 * 1000;
const STEP_DURATIONS_SEC = [2.1, 2.4, 1.9] as const;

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

/**
 * Arrange Pool A cards into 4..8 slots so slot 2 starts as the headline center card,
 * flanked by slot 1 (left) and slot 3 (right). 3-card drafts duplicate to 6 slots for a
 * seamless conveyor wrap without visible duplicates at dwell.
 */
function buildFanDeck(players: readonly PlayerSummary[]): PlayerSummary[] {
  if (players.length < 3) {
    return [...players];
  }
  if (players.length === 3) {
    const [p0, p1, p2] = players;
    return [p2!, p1!, p0!, p2!, p1!, p0!];
  }
  const capped = players.slice(0, 8);
  const last = capped[capped.length - 1]!;
  return [last, capped[1]!, capped[0]!, capped[2]!, ...capped.slice(3, -1)];
}

function DraftTopCardsFan({
  players,
  draftIndex,
}: {
  players: readonly PlayerSummary[];
  draftIndex: number;
}) {
  if (players.length === 0) {
    return null;
  }

  if (players.length < 3) {
    return (
      <div className="relative flex h-[146px] items-center justify-center gap-2 sm:h-[156px]">
        {players.map((player, idx) => (
          <div key={player.id} className="w-[104px] sm:w-[112px]">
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
              size={118}
              priority={draftIndex < 3 && idx === 0}
            />
          </div>
        ))}
      </div>
    );
  }

  const deck = buildFanDeck(players);
  const slotCount = deck.length;
  const stepSec = STEP_DURATIONS_SEC[draftIndex % STEP_DURATIONS_SEC.length]!;
  const dealSec = Number((slotCount * stepSec).toFixed(2));

  return (
    <div
      className="draft-fan"
      data-slots={slotCount}
      style={{ "--draft-deal": `${dealSec}s` } as CSSProperties}
      aria-hidden
    >
      {deck.map((player, slotIdx) => {
        const delaySec = Number((-(dealSec * slotIdx) / slotCount).toFixed(3));
        return (
          <div
            key={`${player.id}-${slotIdx}`}
            className="draft-fan-card"
            data-slot={slotIdx}
            style={{ "--draft-delay": `${delaySec}s` } as CSSProperties}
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
              size={118}
              priority={draftIndex < 3 && slotIdx === 2}
            />
          </div>
        );
      })}
    </div>
  );
}

export function DraftIndexGrid({
  drafts,
  nowMs,
}: {
  drafts: readonly HydratedDraftCard[];
  nowMs: number;
}) {
  const { locale, m } = usePreferences();
  const [liveNowMs, setLiveNowMs] = useState(nowMs);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeCount = drafts.filter(
    (d) => liveNowMs >= Date.parse(d.startsAt) && liveNowMs < Date.parse(d.endsAt),
  ).length;
  const upcomingCount = drafts.filter(
    (d) => liveNowMs < Date.parse(d.startsAt),
  ).length;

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

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-3 py-1 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300">
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span className="tabular-nums">{m.draftActiveCount(activeCount)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-sky-500/45 bg-sky-500/10 px-3 py-1 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-300">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden />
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
            const startMs = Date.parse(draft.startsAt);
            const endMs = Date.parse(draft.endsAt);
            const isUpcoming = liveNowMs < startMs;
            const targetMs = isUpcoming ? startMs : endMs;
            const diffMs = Math.max(0, targetMs - liveNowMs);
            const duration = formatDuration(diffMs, locale);
            const isEndingSoon = !isUpcoming && diffMs <= ENDING_SOON_MS;
            const totalWindowMs = Math.max(1, endMs - startMs);
            const remainingPct = isUpcoming
              ? 0
              : Math.max(4, Math.min(100, (diffMs / totalWindowMs) * 100));

            return (
              <li key={draft.slug}>
                <Link
                  href={`/drafts/${draft.slug}`}
                  className={cn(
                    "draft-card-link group relative flex h-full flex-col justify-between gap-3.5 overflow-hidden rounded-2xl border p-4 pt-5 transition duration-200 hover:-translate-y-0.5 sm:p-5 sm:pt-5.5",
                    isUpcoming
                      ? "border-dashed border-sky-500/45 bg-gradient-to-b from-sky-500/[0.06] via-card to-card hover:border-sky-500/80 hover:shadow-md hover:shadow-sky-500/10 dark:border-sky-400/35 dark:from-sky-400/[0.09] dark:via-card dark:to-card dark:hover:border-sky-400/70"
                      : "border-emerald-500/45 bg-card shadow-xs ring-1 ring-emerald-500/10 hover:border-emerald-500/80 hover:shadow-lg hover:shadow-emerald-500/12 dark:border-emerald-400/35 dark:ring-emerald-400/10 dark:hover:border-emerald-400/75",
                  )}
                >
                  {/* Top status accent strip */}
                  <div
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute inset-x-0 top-0 h-1",
                      isUpcoming
                        ? "bg-gradient-to-r from-sky-400/75 via-indigo-400/75 to-sky-400/75"
                        : "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500",
                    )}
                  />

                  {/* Ambient glow behind featured cards */}
                  <div
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute -top-14 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full blur-3xl transition-opacity group-hover:opacity-100",
                      isUpcoming
                        ? "bg-sky-500/14 opacity-70 dark:bg-sky-400/14"
                        : "bg-emerald-500/18 opacity-80 dark:bg-emerald-400/18",
                    )}
                  />

                  {/* Top status row */}
                  <div className="relative flex items-center justify-between gap-2">
                    {isUpcoming ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/12 px-2.5 py-1 text-[11px] font-bold tracking-[0.08em] text-sky-700 uppercase dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300">
                        <CalendarClock className="size-3 shrink-0" aria-hidden />
                        <span>{m.draftStatusUpcoming}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-bold tracking-[0.08em] text-white uppercase shadow-xs shadow-emerald-600/25 dark:bg-emerald-500 dark:text-zinc-950">
                        <span className="relative flex size-1.5" aria-hidden>
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/85 opacity-80 dark:bg-zinc-950/65" />
                          <span className="relative inline-flex size-1.5 rounded-full bg-white dark:bg-zinc-950" />
                        </span>
                        <span>{m.draftStatusActive}</span>
                      </span>
                    )}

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

                  {/* Auto-Gliding Featured Pool A Cards */}
                  <div className="relative py-1">
                    <DraftTopCardsFan
                      players={draft.featuredPlayers}
                      draftIndex={index}
                    />
                  </div>

                  {/* Title + Odds Pills + Highlighted Timer + CTA */}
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

                    {/* Highlighted Countdown Block (distinct style for remaining vs upcoming) */}
                    {isUpcoming ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-sky-500/40 bg-sky-500/[0.08] px-3 py-2 dark:border-sky-400/35 dark:bg-sky-400/10">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                          <CalendarClock className="size-3.5 shrink-0" aria-hidden />
                          <span>{m.draftTimeUntilStartLabel}</span>
                        </span>
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-xs font-extrabold tracking-tight text-sky-900 tabular-nums dark:bg-sky-400/20 dark:text-sky-100">
                          {duration}
                        </span>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "relative overflow-hidden rounded-xl border px-3 py-2",
                          isEndingSoon
                            ? "border-rose-500/45 bg-rose-500/10 dark:border-rose-400/40 dark:bg-rose-500/14"
                            : "border-emerald-500/35 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/12",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 text-[11px] font-semibold",
                              isEndingSoon
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-emerald-700 dark:text-emerald-300",
                            )}
                          >
                            {isEndingSoon ? (
                              <Flame className="size-3.5 shrink-0" aria-hidden />
                            ) : (
                              <Timer className="size-3.5 shrink-0" aria-hidden />
                            )}
                            <span>
                              {isEndingSoon
                                ? m.draftEndingSoonBadge
                                : m.draftTimeRemainingLabel}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs font-extrabold tracking-tight tabular-nums",
                              isEndingSoon
                                ? "bg-rose-600/15 text-rose-900 dark:bg-rose-400/20 dark:text-rose-100"
                                : "bg-emerald-600/15 text-emerald-950 dark:bg-emerald-400/20 dark:text-emerald-100",
                            )}
                          >
                            {duration}
                          </span>
                        </div>
                        {/* Remaining window progress bar */}
                        <div
                          aria-hidden
                          className={cn(
                            "mt-1.5 h-1 w-full overflow-hidden rounded-full",
                            isEndingSoon
                              ? "bg-rose-500/20 dark:bg-rose-400/20"
                              : "bg-emerald-500/20 dark:bg-emerald-400/20",
                          )}
                        >
                          <div
                            className={cn(
                              "h-full rounded-full",
                              isEndingSoon
                                ? "bg-gradient-to-r from-rose-500 to-amber-500"
                                : "bg-gradient-to-r from-emerald-500 to-teal-400",
                            )}
                            style={{ width: `${remainingPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Card CTA */}
                    <div className="flex items-center justify-end">
                      <span
                        className={cn(
                          "inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition",
                          isUpcoming
                            ? "border border-sky-500/35 bg-sky-500/10 text-sky-800 group-hover:bg-sky-500/18 dark:border-sky-400/30 dark:bg-sky-400/12 dark:text-sky-200 dark:group-hover:bg-sky-400/20"
                            : "bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-zinc-950 shadow-xs group-hover:brightness-105",
                        )}
                      >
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
