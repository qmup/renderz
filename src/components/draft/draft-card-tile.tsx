"use client";

import Link from "next/link";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import type { DraftPoolId } from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

const POOL_PILL_STYLE: Record<DraftPoolId, string> = {
  A: "border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  B: "border-violet-500/45 bg-violet-500/15 text-violet-700 dark:text-violet-300",
  C: "border-border bg-muted/80 text-muted-foreground",
};

const POOL_FRAME_STYLE: Record<DraftPoolId, string> = {
  A: "border-amber-500/55 bg-gradient-to-b from-amber-500/15 via-card to-emerald-500/10 shadow-[0_0_24px_-10px_rgba(245,158,11,0.65)]",
  B: "border-violet-500/40 bg-gradient-to-b from-violet-500/10 via-card to-card",
  C: "border-border/80 bg-card/70",
};

export function DraftCardTile({
  pool,
  ovr,
  player,
  size = 128,
  highlight = false,
  guaranteed = false,
  subtitle,
  compact = false,
  className,
}: {
  pool: DraftPoolId;
  ovr: number;
  player?: PlayerSummary;
  size?: number;
  highlight?: boolean;
  guaranteed?: boolean;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}) {
  const { m } = usePreferences();
  const displayName = player ? cardDisplayName(player) : undefined;
  const pillText = `${m.draftPoolLabel(pool).toUpperCase()} · ${ovr}`;

  const inner = (
    <div
      className={cn(
        "group/card relative flex h-full flex-col items-center justify-between rounded-xl border p-2 text-center transition",
        POOL_FRAME_STYLE[pool],
        highlight && "ring-1 ring-amber-400/70",
        player && "hover:border-foreground/40 hover:-translate-y-0.5",
        compact ? "gap-1.5 p-1.5" : "gap-2 p-2.5",
        className,
      )}
    >
      {guaranteed ? (
        <span className="absolute top-1.5 right-1.5 z-20 rounded-full border border-amber-500/45 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300">
          {m.draftGuaranteedTag}
        </span>
      ) : null}

      {player ? (
        <div className="w-full max-w-[140px]">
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
            size={size}
          />
        </div>
      ) : (
        <div className="flex aspect-square w-full max-w-[140px] flex-col items-center justify-center rounded-lg border border-border/60 bg-gradient-to-b from-muted/60 to-muted/20">
          <span className="font-card text-3xl leading-none font-bold tracking-tight tabular-nums sm:text-4xl">
            {ovr}
          </span>
          <span className="text-muted-foreground mt-1 text-[11px] font-medium">
            {m.draftGenericPlayer}
          </span>
        </div>
      )}

      <div className="flex w-full min-w-0 flex-col items-center gap-1">
        {subtitle ? (
          <span className="text-foreground block w-full truncate text-[11px] font-semibold">
            {subtitle}
          </span>
        ) : null}
        <span
          className={cn(
            "inline-flex max-w-full items-center justify-center truncate rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide tabular-nums",
            POOL_PILL_STYLE[pool],
          )}
        >
          {pillText}
        </span>
      </div>
    </div>
  );

  if (player) {
    return (
      <Link href={`/players/${player.id}`} className="block h-full">
        {inner}
      </Link>
    );
  }
  return inner;
}

export function DraftMiniThumb({
  pool,
  ovr,
  player,
}: {
  pool: DraftPoolId;
  ovr: number;
  player?: PlayerSummary;
}) {
  const content = (
    <div
      className={cn(
        "relative flex h-14 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border transition",
        pool === "A"
          ? "border-amber-500/60 bg-amber-500/15"
          : pool === "B"
            ? "border-violet-500/50 bg-violet-500/10"
            : "border-border bg-muted/40",
        player && "hover:border-foreground/50",
      )}
      title={player ? `${cardDisplayName(player)} (${ovr})` : `${ovr} OVR`}
    >
      {player ? (
        <div className="w-11">
          <PlayerCardArt
            id={player.id}
            kinds={player.availableImageKinds}
            rating={player.rating}
            position={player.position}
            auctionable={player.auctionable}
            displayName={cardDisplayName(player)}
            nameColor={player.nameColor}
            ratingColor={player.ratingColor}
            positionColor={player.positionColor}
            size={48}
          />
        </div>
      ) : (
        <span className="font-card text-muted-foreground text-base font-bold tabular-nums">
          {ovr}
        </span>
      )}
    </div>
  );

  if (player) {
    return <Link href={`/players/${player.id}`}>{content}</Link>;
  }
  return content;
}
