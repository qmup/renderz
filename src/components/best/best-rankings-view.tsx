"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Trophy,
} from "lucide-react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayProgramName, formatStarRating } from "@/lib/display";
import { cardDisplayName } from "@/lib/domain/player";
import type { BestRankingQueryResult } from "@/lib/ranking/catalog-rankings";
import {
  RANKED_POSITIONS,
  type RankedPosition,
} from "@/lib/ranking/position-ranker";
import { cn } from "@/lib/utils";

export type BestUrlState = {
  position: RankedPosition;
  alt: boolean;
  minOvr?: number;
  maxOvr?: number;
  styleLevel?: number;
  auctionable?: boolean;
  shop?: boolean;
  q: string;
  page: number;
};

const PITCH_ROWS: ReadonlyArray<ReadonlyArray<RankedPosition>> = [
  ["ST"],
  ["LW", "RW"],
  ["CAM"],
  ["LM", "CM", "RM"],
  ["CDM"],
  ["LB", "CB", "RB"],
  ["GK"],
];

const POSITION_TITLES_VI: Record<RankedPosition, string> = {
  ST: "Tiền đạo cắm (ST) hay nhất",
  LW: "Tiền đạo cánh trái (LW) hay nhất",
  RW: "Tiền đạo cánh phải (RW) hay nhất",
  CAM: "Tiền vệ công (CAM) hay nhất",
  LM: "Tiền vệ trái (LM) hay nhất",
  CM: "Tiền vệ trung tâm (CM) hay nhất",
  RM: "Tiền vệ phải (RM) hay nhất",
  CDM: "Tiền vệ phòng ngự (CDM) hay nhất",
  LB: "Hậu vệ trái (LB) hay nhất",
  CB: "Trung vệ (CB) hay nhất",
  RB: "Hậu vệ phải (RB) hay nhất",
  GK: "Thủ môn (GK) hay nhất",
};

const POSITION_TITLES_EN: Record<RankedPosition, string> = {
  ST: "Best Strikers (ST)",
  LW: "Best Left Wingers (LW)",
  RW: "Best Right Wingers (RW)",
  CAM: "Best Attacking Midfielders (CAM)",
  LM: "Best Left Midfielders (LM)",
  CM: "Best Central Midfielders (CM)",
  RM: "Best Right Midfielders (RM)",
  CDM: "Best Defensive Midfielders (CDM)",
  LB: "Best Left-Backs (LB)",
  CB: "Best Centre-Backs (CB)",
  RB: "Best Right-Backs (RB)",
  GK: "Best Goalkeepers (GK)",
};

function buildBestHref(state: BestUrlState): string {
  const params = new URLSearchParams();
  if (state.position !== "ST") params.set("position", state.position);
  if (state.alt) params.set("alt", "1");
  if (state.minOvr !== undefined) params.set("minOvr", String(state.minOvr));
  if (state.maxOvr !== undefined) params.set("maxOvr", String(state.maxOvr));
  if (state.styleLevel !== undefined) {
    params.set("styleLevel", String(state.styleLevel));
  }
  if (state.auctionable) params.set("auctionable", "1");
  if (state.shop) params.set("shop", "1");
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.page > 1) params.set("page", String(state.page));
  const qs = params.toString();
  return qs ? `/best?${qs}` : "/best";
}

function rankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "border-amber-400/60 bg-amber-400/15 text-amber-500 dark:text-amber-300";
  }
  if (rank === 2) {
    return "border-slate-400/60 bg-slate-400/15 text-slate-600 dark:text-slate-200";
  }
  if (rank === 3) {
    return "border-orange-500/50 bg-orange-500/15 text-orange-600 dark:text-orange-300";
  }
  return "border-transparent text-muted-foreground";
}

export function BestRankingsView({
  result,
  state,
}: {
  result: BestRankingQueryResult;
  state: BestUrlState;
}) {
  const router = useRouter();
  const { locale, m } = usePreferences();
  const [searchDraft, setSearchDraft] = useState(state.q);

  function navigate(patch: Partial<BestUrlState>) {
    const next: BestUrlState = {
      ...state,
      ...patch,
      page: patch.page ?? 1,
    };
    router.push(buildBestHref(next));
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    navigate({ q: searchDraft.trim(), page: 1 });
  }

  const hasActiveFilters =
    state.minOvr !== undefined ||
    state.maxOvr !== undefined ||
    state.styleLevel !== undefined ||
    state.auctionable === true ||
    state.shop === true ||
    state.q.trim().length > 0;

  const heading =
    locale === "vi"
      ? POSITION_TITLES_VI[result.position]
      : POSITION_TITLES_EN[result.position];

  const ovrPreset =
    state.minOvr === 120 && state.maxOvr === undefined
      ? "120+"
      : state.minOvr === 115 && state.maxOvr === 119
        ? "115-119"
        : state.minOvr === 110 && state.maxOvr === 114
          ? "110-114"
          : "all";

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 pb-14 sm:py-7">
      {/* Hero */}
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Trophy className="size-5 text-amber-500" />
          <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            {m.bestTitle}
          </h1>
        </div>
        <p className="text-muted-foreground max-w-2xl text-sm">
          {m.bestSubtitle}
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          <Badge variant="secondary" className="text-xs font-medium">
            {m.bestPositionsCount}
          </Badge>
          <Badge variant="outline" className="text-xs font-medium">
            {m.bestCardsRanked(result.totalInPosition, result.position)}
          </Badge>
        </div>
      </section>

      {/* Mobile 12-position pill strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {RANKED_POSITIONS.map((pos) => {
          const active = pos === state.position;
          return (
            <button
              key={pos}
              type="button"
              onClick={() => navigate({ position: pos, page: 1 })}
              className={cn(
                "shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                active
                  ? "border-amber-500 bg-amber-500 text-black shadow-xs"
                  : "bg-card hover:bg-muted text-foreground",
              )}
            >
              {pos}
            </button>
          );
        })}
      </div>

      {/* Main 2-column layout */}
      <div className="grid gap-5 lg:grid-cols-[270px_1fr] lg:items-start">
        {/* Left sidebar: Tactical Pitch + Quick Filters */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-16">
          {/* Football Pitch selector (Desktop) */}
          <div className="bg-card hidden flex-col gap-2.5 rounded-xl border p-3.5 lg:flex">
            <div className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
              {m.bestPitchLabel}
            </div>
            <div className="relative flex flex-col justify-between gap-2.5 overflow-hidden rounded-xl border border-emerald-500/25 bg-gradient-to-b from-emerald-950/90 via-emerald-900/80 to-emerald-950/90 px-3 py-4">
              {/* Subtle pitch markings */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-white/15"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-10 top-0 h-10 rounded-b-lg border-x border-b border-white/15"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-10 bottom-0 h-10 rounded-t-lg border-x border-t border-white/15"
              />

              {PITCH_ROWS.map((row, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "relative z-10 flex items-center",
                    row.length === 1
                      ? "justify-center"
                      : row.length === 2
                        ? "justify-between px-2"
                        : "justify-between",
                  )}
                >
                  {row.map((pos) => {
                    const active = pos === state.position;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => navigate({ position: pos, page: 1 })}
                        className={cn(
                          "min-w-12 rounded-lg border px-2.5 py-1.5 text-center text-xs font-bold tracking-wide transition-all",
                          active
                            ? "scale-105 border-amber-300 bg-gradient-to-b from-amber-300 to-amber-500 text-black shadow-md shadow-amber-500/30"
                            : "border-white/15 bg-black/55 text-white/90 hover:border-white/40 hover:bg-black/75",
                        )}
                      >
                        {pos}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Quick Filters card */}
          <div className="bg-card flex flex-col gap-3 rounded-xl border p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                {m.bestQuickFilters}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft("");
                    navigate({
                      minOvr: undefined,
                      maxOvr: undefined,
                      styleLevel: undefined,
                      auctionable: undefined,
                      shop: undefined,
                      q: "",
                      page: 1,
                    });
                  }}
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-[11px]"
                >
                  <RotateCcw className="size-3" />
                  {m.bestResetFilters}
                </button>
              )}
            </div>

            {/* Search player rank */}
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 size-3.5" />
              <Input
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder={m.bestSearchPlaceholder}
                className="h-8 pl-8 text-xs"
              />
            </form>

            {/* Include alternate positions toggle */}
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs">
              <span className="font-medium">{m.bestIncludeAlt}</span>
              <input
                type="checkbox"
                checked={state.alt}
                onChange={(e) => navigate({ alt: e.target.checked, page: 1 })}
                className="accent-primary size-4"
              />
            </label>

            {/* OVR preset chips */}
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ["all", m.bestFilterAllOvr, undefined, undefined],
                  ["120+", "120+ OVR", 120, undefined],
                  ["115-119", "115–119", 115, 119],
                  ["110-114", "110–114", 110, 114],
                ] as const
              ).map(([key, label, minOvr, maxOvr]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigate({ minOvr, maxOvr, page: 1 })}
                  className={cn(
                    "rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors",
                    ovrPreset === key
                      ? "border-primary bg-primary/10 text-primary"
                      : "hover:bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* PlayStyle / Auctionable / Shop quick toggles */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  navigate({
                    styleLevel: state.styleLevel === 2 ? undefined : 2,
                    page: 1,
                  })
                }
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  state.styleLevel === 2
                    ? "border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {m.bestFilterPs2}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    styleLevel: state.styleLevel === 3 ? undefined : 3,
                    page: 1,
                  })
                }
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  state.styleLevel === 3
                    ? "border-purple-500 bg-purple-500/15 text-purple-600 dark:text-purple-300"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {m.bestFilterPs3}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    auctionable: state.auctionable ? undefined : true,
                    page: 1,
                  })
                }
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  state.auctionable
                    ? "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {m.auctionable}
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    shop: state.shop ? undefined : true,
                    page: 1,
                  })
                }
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  state.shop
                    ? "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {m.bestFilterInShop}
              </button>
            </div>
          </div>
        </aside>

        {/* Right column: Ranked Player List */}
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold sm:text-xl">
                {heading}
              </h2>
            </div>
            <p className="text-muted-foreground text-xs tabular-nums">
              {m.bestShowing(result.items.length, result.totalFiltered)}
            </p>
          </div>

          {result.items.length === 0 ? (
            <div className="bg-card text-muted-foreground rounded-xl border px-4 py-14 text-center text-sm">
              {m.bestEmpty}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {result.items.map((entry) => {
                const p = entry.player;
                const program = displayProgramName(p.programName, p.programId);
                const wf = formatStarRating(p.weakFoot);
                const sm = formatStarRating(p.skillMovesLevel);
                return (
                  <Link
                    key={`${entry.position}-${p.id}`}
                    href={`/players/${p.id}`}
                    className={cn(
                      "bg-card hover:bg-muted/60 group flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors sm:gap-4 sm:px-4 sm:py-2.5",
                      entry.rank === 1 &&
                        "border-amber-500/45 bg-amber-500/[0.04]",
                    )}
                  >
                    {/* Rank # */}
                    <div
                      className={cn(
                        "flex w-10 shrink-0 items-center justify-center rounded-lg border py-1 font-mono text-sm font-bold tabular-nums sm:w-12 sm:text-base",
                        rankBadgeClass(entry.rank),
                      )}
                    >
                      #{entry.rank}
                    </div>

                    {/* Card art */}
                    <div className="w-14 shrink-0 sm:w-16">
                      <PlayerCardArt
                        id={p.id}
                        kinds={p.availableImageKinds}
                        displayName={cardDisplayName(p)}
                        rating={p.rating}
                        position={p.position}
                        auctionable={p.auctionable}
                        playStyles={p.playStyles}
                        nameColor={p.nameColor}
                        ratingColor={p.ratingColor}
                        positionColor={p.positionColor}
                        size={64}
                      />
                    </div>

                    {/* Name, Program, Meta highlights */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="group-hover:text-primary truncate text-sm font-bold transition-colors sm:text-base">
                          {p.name}
                        </span>
                        {entry.isAlt && (
                          <Badge
                            variant="outline"
                            className="h-4 border-amber-500/50 px-1 text-[10px] font-bold text-amber-600 dark:text-amber-400"
                          >
                            {m.bestAltBadge}
                          </Badge>
                        )}
                      </div>
                      {program && (
                        <p className="text-muted-foreground truncate text-xs">
                          {program}
                        </p>
                      )}
                      <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                        {wf && <span>WF {wf}</span>}
                        {sm && <span>SM {sm}</span>}
                        {p.heightCm && <span>{p.heightCm}cm</span>}
                        {p.playStyles.length > 0 && (
                          <span className="text-foreground/80 font-medium">
                            {p.playStyles.length} PlayStyle
                          </span>
                        )}
                      </div>
                    </div>

                    {/* OVR column */}
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
                        OVR
                      </span>
                      <span className="font-heading text-xl leading-none font-bold tabular-nums sm:text-2xl">
                        {p.rating}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {result.totalPages > 1 && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t pt-3">
              <Button
                variant="outline"
                size="sm"
                disabled={result.page <= 1}
                onClick={() => navigate({ page: result.page - 1 })}
              >
                <ChevronLeft className="mr-1 size-4" />
                {locale === "vi" ? "Trước" : "Prev"}
              </Button>
              <span className="text-muted-foreground text-xs tabular-nums">
                {locale === "vi"
                  ? `Trang ${result.page} / ${result.totalPages}`
                  : `Page ${result.page} / ${result.totalPages}`}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={result.page >= result.totalPages}
                onClick={() => navigate({ page: result.page + 1 })}
              >
                {locale === "vi" ? "Tiếp" : "Next"}
                <ChevronRight className="ml-1 size-4" />
              </Button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
