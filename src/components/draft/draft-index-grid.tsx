"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarClock,
  ChevronUp,
  Crown,
  Flame,
  LayoutGrid,
} from "lucide-react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  compareDraftsAt,
  draftStatusAt,
  isDraftEndingSoonAt,
  partitionPoolAPlayers,
  type HydratedDraftCard,
} from "@/lib/draft/types";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

type VisibleDraftStatus = "upcoming" | "active";
type DraftFilterKey = "all" | VisibleDraftStatus;

const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

const VI_WEEKDAY_BY_SHORT: Record<string, string> = {
  Sun: "Chủ Nhật",
  Mon: "Thứ Hai",
  Tue: "Thứ Ba",
  Wed: "Thứ Tư",
  Thu: "Thứ Năm",
  Fri: "Thứ Sáu",
  Sat: "Thứ Bảy",
};

function formatScheduleEndpoint(iso: string, locale: string): string | null {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: VN_TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).formatToParts(parsed);

  const weekdayShort = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";

  if (locale === "vi") {
    const weekdayVi = VI_WEEKDAY_BY_SHORT[weekdayShort] ?? weekdayShort;
    return `${weekdayVi}, ${day}/${month}`;
  }

  const enDate = new Intl.DateTimeFormat("en-US", {
    timeZone: VN_TIMEZONE,
    month: "short",
    day: "2-digit",
  }).format(parsed);

  return `${weekdayShort}, ${enDate}`;
}

function formatOvrRange(players: readonly PlayerSummary[]): string {
  if (players.length === 0) return "";
  let min = players[0]!.rating;
  let max = players[0]!.rating;
  for (const p of players) {
    if (p.rating < min) min = p.rating;
    if (p.rating > max) max = p.rating;
  }
  return min === max ? `${max} OVR` : `${min}–${max} OVR`;
}

function DraftScheduleBanner({
  startsAt,
  endsAt,
  isUpcoming,
  isEndingSoon,
  hasBackground,
}: {
  startsAt: string;
  endsAt: string;
  isUpcoming: boolean;
  isEndingSoon: boolean;
  hasBackground: boolean;
}) {
  const { locale, m } = usePreferences();
  const start = formatScheduleEndpoint(startsAt, locale);
  const end = formatScheduleEndpoint(endsAt, locale);
  if (!start || !end) {
    return null;
  }

  return (
    <div
      className={cn(
        "grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-3 py-2 sm:px-3.5 sm:py-2.5",
        hasBackground
          ? cn(
              "backdrop-blur-md",
              isUpcoming
                ? "border-sky-400/35 bg-black/50"
                : isEndingSoon
                  ? "border-rose-400/40 bg-black/50"
                  : "border-emerald-400/35 bg-black/50",
            )
          : isUpcoming
            ? "border-sky-500/40 bg-sky-500/[0.09] dark:border-sky-400/35 dark:bg-sky-400/[0.11]"
            : isEndingSoon
              ? "border-rose-500/45 bg-rose-500/[0.09] dark:border-rose-400/40 dark:bg-rose-500/[0.13]"
              : "border-emerald-500/35 bg-emerald-500/[0.09] dark:border-emerald-400/30 dark:bg-emerald-500/[0.11]",
      )}
    >
      {/* Start Date */}
      <div className="flex min-w-0 flex-col">
        <span
          className={cn(
            "text-[10px] leading-tight font-bold tracking-wider uppercase",
            hasBackground
              ? isUpcoming
                ? "text-sky-300"
                : isEndingSoon
                  ? "text-rose-300"
                  : "text-emerald-300"
              : isUpcoming
                ? "text-sky-700/90 dark:text-sky-300/90"
                : isEndingSoon
                  ? "text-rose-700/90 dark:text-rose-300/90"
                  : "text-emerald-700/90 dark:text-emerald-300/90",
          )}
        >
          {m.draftStartsAtLabel}
        </span>
        <span
          className={cn(
            "mt-0.5 text-[13.5px] leading-snug font-extrabold tracking-tight whitespace-nowrap tabular-nums sm:text-[15px]",
            hasBackground ? "text-white" : "text-foreground",
          )}
        >
          {start}
        </span>
      </div>

      {/* Connector Arrow */}
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border",
          hasBackground
            ? isUpcoming
              ? "border-sky-400/40 bg-sky-400/15 text-sky-300"
              : isEndingSoon
                ? "border-rose-400/40 bg-rose-500/20 text-rose-300"
                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
            : isUpcoming
              ? "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300"
              : isEndingSoon
                ? "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/18 dark:text-rose-300"
                : "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300",
        )}
      >
        <ArrowRight className="size-3.5" />
      </span>

      {/* End Date */}
      <div className="flex min-w-0 flex-col items-end text-right">
        <span
          className={cn(
            "text-[10px] leading-tight font-bold tracking-wider uppercase",
            hasBackground
              ? isUpcoming
                ? "text-sky-300"
                : isEndingSoon
                  ? "text-rose-300"
                  : "text-emerald-300"
              : isUpcoming
                ? "text-sky-700/90 dark:text-sky-300/90"
                : isEndingSoon
                  ? "text-rose-700/90 dark:text-rose-300/90"
                  : "text-emerald-700/90 dark:text-emerald-300/90",
          )}
        >
          {m.draftEndsAtLabel}
        </span>
        <span
          className={cn(
            "mt-0.5 text-[13.5px] leading-snug font-extrabold tracking-tight whitespace-nowrap tabular-nums sm:text-[15px]",
            hasBackground ? "text-white" : "text-foreground",
          )}
        >
          {end}
        </span>
      </div>
    </div>
  );
}

function HeadlinePoolAStage({
  players,
  headlineOvr,
  priorityCard,
  hasBackground,
}: {
  players: readonly PlayerSummary[];
  headlineOvr: number;
  priorityCard: boolean;
  hasBackground: boolean;
}) {
  const { m } = usePreferences();
  const count = players.length;
  const artSize = count === 1 ? 160 : count === 2 ? 140 : count === 3 ? 130 : 120;

  return (
    <div
      className={cn(
        "relative flex flex-col items-center gap-2.5 overflow-hidden rounded-2xl border px-2.5 py-3 sm:gap-3 sm:px-4 sm:py-4",
        hasBackground
          ? "border-amber-400/30 bg-black/28 backdrop-blur-[2px]"
          : "border-amber-500/30 bg-gradient-to-b from-amber-500/[0.11] via-amber-500/[0.03] to-emerald-500/[0.06] dark:border-amber-400/25 dark:from-amber-400/[0.13] dark:via-amber-400/[0.03] dark:to-emerald-500/[0.06]",
      )}
    >
      {/* Breathing golden spotlight aura */}
      <div
        aria-hidden
        className="draft-hero-halo pointer-events-none absolute top-1/2 left-1/2 h-40 w-64 rounded-full bg-amber-400/25 blur-3xl dark:bg-amber-400/22"
      />

      {/* Glowing podium ring at bottom */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-2 left-1/2 h-3 w-44 -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-amber-400/40 to-transparent blur-sm"
      />

      {/* Spotlight header pill */}
      <span
        className={cn(
          "relative z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold tracking-[0.1em] uppercase shadow-2xs",
          hasBackground
            ? "border-amber-400/45 bg-black/60 text-amber-200 backdrop-blur-xs"
            : "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200",
        )}
      >
        <Crown
          className={cn(
            "size-3 shrink-0",
            hasBackground
              ? "text-amber-300"
              : "text-amber-600 dark:text-amber-300",
          )}
          aria-hidden
        />
        <span className="tabular-nums">{m.draftHeadlineBadge(headlineOvr)}</span>
      </span>

      {/* Always-visible Headline Card(s) */}
      <div
        className={cn(
          "relative z-10 w-full",
          count === 1 && "flex justify-center",
          count === 2 && "flex items-end justify-center gap-3 sm:gap-6",
          count === 3 &&
            "mx-auto grid max-w-[336px] grid-cols-3 items-end justify-items-center gap-1.5 sm:max-w-[436px] sm:gap-3.5",
          count >= 4 && "flex flex-wrap items-end justify-center gap-2 sm:gap-4",
        )}
      >
        {players.map((player, idx) => {
          const displayName = cardDisplayName(player);
          const isCenterTrio = count === 3 && idx === 1;
          const floatDelaySec = Number((idx * 0.55).toFixed(2));
          const sheenDelaySec = Number((0.35 + idx * 0.85).toFixed(2));

          return (
            <div
              key={player.id}
              className={cn(
                "flex flex-col items-center",
                count === 1 && "w-[136px] sm:w-[158px]",
                count === 2 && "w-[116px] sm:w-[138px]",
                count === 3 && "w-full max-w-[102px] sm:max-w-[132px]",
                count >= 4 && "w-[94px] sm:w-[120px]",
                isCenterTrio && "-translate-y-1 sm:-translate-y-1.5",
              )}
            >
              <Link
                href={`/players/${player.id}`}
                style={
                  {
                    "--hero-delay": `${floatDelaySec}s`,
                    "--sheen-delay": `${sheenDelaySec}s`,
                  } as CSSProperties
                }
                className="draft-hero-float group/hero flex w-full flex-col items-center gap-1.5 focus-visible:outline-none"
              >
                <div className="relative w-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.34)] transition-transform duration-300 ease-out group-hover/hero:-translate-y-1 group-hover/hero:scale-[1.06] group-hover/hero:drop-shadow-[0_16px_26px_rgba(245,158,11,0.38)] group-focus-visible/hero:scale-[1.06] dark:drop-shadow-[0_14px_24px_rgba(0,0,0,0.6)]">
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
                    size={artSize}
                    priority={priorityCard && idx < 2}
                  />
                  {/* Clipped holographic foil shimmer */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-[8%] overflow-hidden rounded-xl"
                  >
                    <span className="draft-hero-sheen absolute -inset-4 block" />
                  </span>
                </div>

                <div
                  className={cn(
                    "flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold shadow-2xs backdrop-blur-xs transition-colors",
                    hasBackground
                      ? "border-amber-400/35 bg-black/72 text-white group-hover/hero:border-amber-400/80 group-hover/hero:text-amber-300"
                      : "border-amber-500/30 bg-background/85 group-hover/hero:border-amber-500/70 group-hover/hero:text-amber-700 dark:border-amber-400/25 dark:bg-zinc-900/85 dark:group-hover/hero:border-amber-400/70 dark:group-hover/hero:text-amber-300",
                  )}
                >
                  <span className="truncate">{displayName}</span>
                  {player.position ? (
                    <span
                      className={cn(
                        "shrink-0 text-[9.5px] font-bold uppercase",
                        hasBackground
                          ? "text-white/70"
                          : "text-muted-foreground",
                      )}
                    >
                      · {player.position}
                    </span>
                  ) : null}
                </div>
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SubCardItem({
  player,
  hasBackground,
  className,
  style,
}: {
  player: PlayerSummary;
  hasBackground: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const displayName = cardDisplayName(player);
  return (
    <Link
      href={`/players/${player.id}`}
      style={style}
      className={cn(
        "group/sub flex shrink-0 flex-col items-center gap-1 rounded-xl p-1 text-center opacity-90 transition duration-200 hover:-translate-y-0.5 hover:scale-[1.05] hover:opacity-100 focus-visible:opacity-100",
        hasBackground
          ? "text-white hover:bg-white/[0.1]"
          : "hover:bg-background/70 dark:hover:bg-white/[0.06]",
        className,
      )}
    >
      <div className="w-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.28)]">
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
          size={92}
        />
      </div>
      <span className="w-full truncate text-[10.5px] leading-tight font-semibold">
        {displayName}
      </span>
      <span
        className={cn(
          "text-[9.5px] leading-none font-medium tabular-nums",
          hasBackground ? "text-white/70" : "text-muted-foreground",
        )}
      >
        {player.position ? `${player.position} · ` : ""}
        {player.rating}
      </span>
    </Link>
  );
}

function SubPoolAShelf({
  players,
  hasBackground,
}: {
  players: readonly PlayerSummary[];
  hasBackground: boolean;
}) {
  const { m } = usePreferences();
  const [expanded, setExpanded] = useState(false);

  if (players.length === 0) {
    return null;
  }

  const ovrRange = formatOvrRange(players);
  const canMarquee = players.length >= 2;
  const marqueeDurationSec = Number(Math.max(10, players.length * 4.6).toFixed(1));

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-2.5 sm:gap-2.5 sm:p-3",
        hasBackground
          ? "border-white/15 bg-black/52 backdrop-blur-md"
          : "border-border/80 bg-muted/35 dark:border-white/10 dark:bg-white/[0.03]",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
          <span
            className={cn(
              "font-bold tracking-wider uppercase",
              hasBackground ? "text-white/75" : "text-muted-foreground",
            )}
          >
            {m.draftSubPoolALabel}
          </span>
          <span
            className={cn(
              "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
              hasBackground
                ? "border-white/20 bg-white/10 text-white"
                : "border-border/80 bg-background/80 dark:bg-zinc-900/75",
            )}
          >
            {ovrRange}
          </span>
        </div>

        {canMarquee ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className={cn(
              "inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-2xs transition active:scale-[0.98]",
              hasBackground
                ? "border-white/20 bg-white/12 text-white hover:border-amber-400/60 hover:bg-amber-400/20"
                : "border-border/85 bg-background/90 text-foreground hover:border-amber-500/50 hover:bg-amber-500/10 dark:bg-zinc-900/85 dark:hover:border-amber-400/50 dark:hover:bg-amber-400/12",
            )}
          >
            {expanded ? (
              <>
                <ChevronUp className="size-3.5 shrink-0" aria-hidden />
                <span>{m.draftShowMarquee}</span>
              </>
            ) : (
              <>
                <LayoutGrid className="size-3 shrink-0" aria-hidden />
                <span>{m.draftShowAll}</span>
              </>
            )}
          </button>
        ) : null}
      </div>

      {!canMarquee ? (
        <div className="flex justify-center">
          <SubCardItem
            player={players[0]!}
            hasBackground={hasBackground}
            className="w-[84px] sm:w-[92px]"
          />
        </div>
      ) : expanded ? (
        <div className="flex flex-wrap justify-center gap-2 pt-0.5 sm:gap-2.5">
          {players.map((player, idx) => (
            <SubCardItem
              key={player.id}
              player={player}
              hasBackground={hasBackground}
              className="draft-expand-card w-[82px] sm:w-[92px]"
              style={{ "--expand-delay": `${idx * 35}ms` } as CSSProperties}
            />
          ))}
        </div>
      ) : (
        <div
          className="draft-marquee-viewport mx-auto w-full overflow-hidden py-0.5"
          style={
            {
              "--sub-count": players.length,
              "--marquee-dur": `${marqueeDurationSec}s`,
            } as CSSProperties
          }
        >
          <div className="draft-marquee-track flex w-max items-start">
            <div className="flex shrink-0 items-start">
              {players.map((player) => (
                <SubCardItem
                  key={player.id}
                  player={player}
                  hasBackground={hasBackground}
                  className="mr-2.5 w-[84px] sm:mr-3 sm:w-[92px]"
                />
              ))}
            </div>
            <div className="draft-marquee-clone flex shrink-0 items-start" aria-hidden>
              {players.map((player) => (
                <SubCardItem
                  key={`clone-${player.id}`}
                  player={player}
                  hasBackground={hasBackground}
                  className="mr-2.5 w-[84px] sm:mr-3 sm:w-[92px]"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type EnrichedDraftItem = {
  draft: HydratedDraftCard;
  status: VisibleDraftStatus;
  isEndingSoon: boolean;
  headlinePlayers: PlayerSummary[];
  subPlayers: PlayerSummary[];
  headlineOvr: number | null;
};

function DraftShowcaseCard({
  item,
  priorityCard,
}: {
  item: EnrichedDraftItem;
  priorityCard: boolean;
}) {
  const { locale, m } = usePreferences();
  const [bgFailed, setBgFailed] = useState(false);
  const {
    draft,
    status,
    isEndingSoon,
    headlinePlayers,
    subPlayers,
    headlineOvr,
  } = item;

  const isUpcoming = status === "upcoming";
  const title = locale === "vi" ? draft.titleVi : draft.titleEn;
  const spanWide = headlinePlayers.length >= 4;
  const hasBackground = Boolean(draft.backgroundImage) && !bgFailed;

  return (
    <article
      id={draft.slug}
      style={
        hasBackground
          ? { backgroundColor: draft.themeColor ?? "#06080d" }
          : undefined
      }
      className={cn(
        "group/draft relative flex scroll-mt-20 flex-col justify-between gap-3 overflow-hidden rounded-2xl border p-3.5 pt-4.5 sm:gap-3.5 sm:p-5 sm:pt-5.5",
        spanWide && "lg:col-span-2",
        hasBackground
          ? cn(
              "text-white shadow-md",
              isUpcoming
                ? "border-dashed border-sky-400/55 ring-1 ring-sky-400/15"
                : isEndingSoon
                  ? "border-rose-400/55 ring-1 ring-rose-400/20"
                  : "border-emerald-400/45 ring-1 ring-emerald-400/15",
            )
          : isUpcoming
            ? "border-dashed border-sky-500/45 bg-gradient-to-b from-sky-500/[0.06] via-card to-card dark:border-sky-400/35 dark:from-sky-400/[0.08] dark:via-card dark:to-card"
            : isEndingSoon
              ? "border-rose-500/45 bg-card shadow-xs ring-1 ring-rose-500/10 dark:border-rose-400/35 dark:ring-rose-400/10"
              : "border-emerald-500/40 bg-card shadow-xs ring-1 ring-emerald-500/10 dark:border-emerald-400/30 dark:ring-emerald-400/10",
      )}
    >
      {/* Per-draft event artwork background + cinematic readability scrim */}
      {hasBackground && draft.backgroundImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={draft.backgroundImage}
            alt=""
            aria-hidden
            loading={priorityCard ? "eager" : "lazy"}
            decoding="async"
            onError={() => setBgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-85 transition-transform duration-700 ease-out group-hover/draft:scale-[1.035]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/76 via-black/44 to-black/84"
          />
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 h-32 opacity-35",
              isUpcoming
                ? "bg-gradient-to-b from-sky-500/45 to-transparent"
                : isEndingSoon
                  ? "bg-gradient-to-b from-rose-500/45 to-transparent"
                  : "bg-gradient-to-b from-emerald-500/40 to-transparent",
            )}
          />
        </>
      ) : null}

      {/* Top status accent strip */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-10 h-1",
          isUpcoming
            ? "bg-gradient-to-r from-sky-400/90 via-indigo-400/90 to-sky-400/90"
            : isEndingSoon
              ? "bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500"
              : "bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500",
        )}
      />

      {/* Header: Status Badges + Title + Dedicated Start/End Schedule Banner */}
      <div className="relative z-10 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isUpcoming ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] uppercase",
                  hasBackground
                    ? "border-sky-400/45 bg-sky-500/25 text-sky-200 backdrop-blur-xs"
                    : "border-sky-500/40 bg-sky-500/12 text-sky-700 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-300",
                )}
              >
                <CalendarClock className="size-3 shrink-0" aria-hidden />
                <span>{m.draftStatusUpcoming}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.07em] text-zinc-950 uppercase shadow-2xs shadow-emerald-500/30">
                <span className="relative flex size-1.5" aria-hidden>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-950/65 opacity-80" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-zinc-950" />
                </span>
                <span>{m.draftStatusActive}</span>
              </span>
            )}

            {isEndingSoon ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold tracking-wider uppercase",
                  hasBackground
                    ? "border-rose-400/50 bg-rose-500/30 text-rose-100 backdrop-blur-xs"
                    : "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/18 dark:text-rose-200",
                )}
              >
                <Flame className="size-2.5 shrink-0" aria-hidden />
                <span>{m.draftEndingSoonBadge}</span>
              </span>
            ) : null}
          </div>

          {draft.programLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={draft.programLogo}
              alt=""
              className={cn(
                "h-6 w-auto shrink-0 object-contain sm:h-7",
                hasBackground && "drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]",
              )}
            />
          ) : null}
        </div>

        <h3
          className={cn(
            "font-heading text-[17px] leading-tight font-bold tracking-tight uppercase sm:text-xl",
            hasBackground && "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]",
          )}
        >
          {title}
        </h3>

        <DraftScheduleBanner
          startsAt={draft.startsAt}
          endsAt={draft.endsAt}
          isUpcoming={isUpcoming}
          isEndingSoon={isEndingSoon}
          hasBackground={hasBackground}
        />
      </div>

      {/* Pool A Cards Display */}
      {headlinePlayers.length > 0 && headlineOvr !== null ? (
        <div className="relative z-10 flex flex-col gap-2.5 sm:gap-3">
          <HeadlinePoolAStage
            players={headlinePlayers}
            headlineOvr={headlineOvr}
            priorityCard={priorityCard}
            hasBackground={hasBackground}
          />
          <SubPoolAShelf players={subPlayers} hasBackground={hasBackground} />
        </div>
      ) : (
        <div
          className={cn(
            "relative z-10 flex min-h-[128px] items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center",
            hasBackground && "border-white/25 bg-black/40 backdrop-blur-xs",
          )}
        >
          <p
            className={cn(
              "text-xs",
              hasBackground ? "text-white/75" : "text-muted-foreground",
            )}
          >
            {m.draftPendingCards}
          </p>
        </div>
      )}
    </article>
  );
}

export function DraftIndexGrid({
  drafts,
  nowMs,
}: {
  drafts: readonly HydratedDraftCard[];
  nowMs: number;
}) {
  const { m } = usePreferences();
  const [filter, setFilter] = useState<DraftFilterKey>("all");

  const enrichedDrafts = useMemo<EnrichedDraftItem[]>(() => {
    const nonEnded = drafts.filter(
      (draft) => draftStatusAt(draft, nowMs) !== "ended",
    );
    const sorted = [...nonEnded].sort((a, b) => compareDraftsAt(a, b, nowMs));
    return sorted.map((draft) => {
      const status =
        draftStatusAt(draft, nowMs) === "upcoming" ? "upcoming" : "active";
      const isEndingSoon = isDraftEndingSoonAt(draft, nowMs);
      const partitioned = partitionPoolAPlayers(draft.poolAPlayers);

      return {
        draft,
        status,
        isEndingSoon,
        ...partitioned,
      };
    });
  }, [drafts, nowMs]);

  const sections = useMemo(() => {
    const upcoming: EnrichedDraftItem[] = [];
    const active: EnrichedDraftItem[] = [];
    for (const item of enrichedDrafts) {
      if (item.status === "upcoming") upcoming.push(item);
      else active.push(item);
    }
    return { upcoming, active };
  }, [enrichedDrafts]);

  const visibleSections = useMemo(() => {
    const defs: Array<{
      key: VisibleDraftStatus;
      label: string;
      items: EnrichedDraftItem[];
    }> = [
      {
        key: "upcoming",
        label: m.draftStatusUpcoming,
        items: sections.upcoming,
      },
      {
        key: "active",
        label: m.draftStatusActive,
        items: sections.active,
      },
    ];
    if (filter === "all") {
      return defs.filter((sec) => sec.items.length > 0);
    }
    return defs.filter((sec) => sec.key === filter && sec.items.length > 0);
  }, [filter, m.draftStatusActive, m.draftStatusUpcoming, sections]);

  let renderedIndex = 0;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3.5 py-4 sm:gap-6 sm:px-4 sm:py-8">
      {/* Page Header & Mobile-First Status Tabs (Upcoming -> Active) */}
      <header className="flex flex-col gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight uppercase sm:text-3xl">
            {m.draftIndexTitle}
          </h1>
          <p className="text-muted-foreground mt-0.5 max-w-2xl text-xs sm:mt-1 sm:text-sm">
            {m.draftIndexSubtitle}
          </p>
        </div>

        {enrichedDrafts.length > 0 ? (
          <div
            role="tablist"
            aria-label={m.draftIndexTitle}
            className="flex flex-wrap items-center gap-1.5 text-xs font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === "all"}
              onClick={() => setFilter("all")}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 tabular-nums transition sm:h-8.5",
                filter === "all"
                  ? "border-foreground/30 bg-foreground text-background shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{m.draftFilterAll(enrichedDrafts.length)}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filter === "upcoming"}
              onClick={() => setFilter("upcoming")}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed px-3 tabular-nums transition sm:h-8.5",
                filter === "upcoming"
                  ? "border-sky-500/70 bg-sky-500/18 text-sky-800 shadow-xs dark:border-sky-400/65 dark:bg-sky-400/20 dark:text-sky-200"
                  : "border-sky-500/45 bg-sky-500/10 text-sky-700 hover:bg-sky-500/16 dark:border-sky-400/35 dark:bg-sky-400/12 dark:text-sky-300",
              )}
            >
              <CalendarClock className="size-3.5 shrink-0" aria-hidden />
              <span>{m.draftFilterUpcoming(sections.upcoming.length)}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filter === "active"}
              onClick={() => setFilter("active")}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-full border px-3 tabular-nums transition sm:h-8.5",
                filter === "active"
                  ? "border-emerald-500/60 bg-emerald-500/18 text-emerald-800 shadow-xs dark:border-emerald-400/60 dark:bg-emerald-400/20 dark:text-emerald-200"
                  : "border-emerald-500/35 bg-emerald-500/8 text-emerald-700 hover:bg-emerald-500/14 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300",
              )}
            >
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <span>{m.draftFilterActive(sections.active.length)}</span>
            </button>
          </div>
        ) : null}
      </header>

      {/* Grouped Draft Sections: Upcoming -> Active */}
      {enrichedDrafts.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-12 text-center">
          <p className="text-muted-foreground text-sm">{m.draftEmptyList}</p>
        </div>
      ) : visibleSections.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
          <p className="text-muted-foreground text-sm">{m.draftEmptyFilter}</p>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold transition hover:bg-muted"
          >
            {m.draftResetFilter}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-6 sm:gap-8">
          {visibleSections.map((section) => (
            <section
              key={section.key}
              aria-labelledby={`draft-section-${section.key}`}
              className="flex flex-col gap-3 sm:gap-3.5"
            >
              <div className="flex items-center gap-2">
                {section.key === "upcoming" ? (
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/12 text-sky-600 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300">
                    <CalendarClock className="size-3.5" aria-hidden />
                  </span>
                ) : (
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/12 dark:border-emerald-400/30 dark:bg-emerald-400/15">
                    <span className="relative flex size-2" aria-hidden>
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                    </span>
                  </span>
                )}

                <h2
                  id={`draft-section-${section.key}`}
                  className="font-heading text-sm font-bold tracking-wide uppercase sm:text-lg"
                >
                  {section.label}
                </h2>
                <span className="text-muted-foreground rounded-full border border-border/80 bg-muted/50 px-2 py-0.5 text-[11px] font-semibold tabular-nums">
                  {section.items.length}
                </span>
                <div aria-hidden className="bg-border/70 h-px flex-1" />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
                {section.items.map((item) => {
                  const isPriority = renderedIndex < 2;
                  renderedIndex += 1;
                  return (
                    <DraftShowcaseCard
                      key={item.draft.slug}
                      item={item}
                      priorityCard={isPriority}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
