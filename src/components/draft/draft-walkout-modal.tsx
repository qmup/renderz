"use client";

import { useEffect } from "react";
import { Sparkles, X } from "lucide-react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import type { DraftPull } from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

export function DraftWalkoutModal({
  pull,
  player,
  onClose,
}: {
  pull: DraftPull | null;
  player?: PlayerSummary;
  onClose: () => void;
}) {
  const { m } = usePreferences();

  useEffect(() => {
    if (!pull) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pull, onClose]);

  if (!pull || !player) {
    return null;
  }

  const isPoolA = pull.pool === "A";
  const displayName = cardDisplayName(player);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.draftsTitle}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-zinc-950/92 p-4 text-zinc-50 backdrop-blur-md"
    >
      {/* Ambient flare */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute size-[420px] rounded-full blur-3xl sm:size-[560px]",
          isPoolA
            ? "bg-gradient-to-tr from-amber-500/35 via-yellow-300/25 to-emerald-400/25"
            : "bg-gradient-to-tr from-violet-600/35 via-indigo-400/20 to-sky-400/20",
        )}
      />

      <div className="absolute top-4 right-4 z-10">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          className="h-10 gap-1.5 border-white/20 bg-white/10 px-4 text-white hover:bg-white/20 hover:text-white"
        >
          <span>{m.draftSkipWalkout}</span>
          <X className="size-4" />
        </Button>
      </div>

      <div
        className="relative z-10 flex flex-col items-center gap-4 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-300"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold tracking-[0.16em] uppercase",
            isPoolA
              ? "border-amber-400/60 bg-amber-400/20 text-amber-200"
              : "border-violet-400/60 bg-violet-500/20 text-violet-200",
          )}
        >
          <Sparkles className="size-3.5" />
          <span>{isPoolA ? m.draftWalkoutPoolA : m.draftWalkoutPoolB}</span>
          {pull.guaranteed ? <span>· {m.draftGuaranteedTag}</span> : null}
        </div>

        <div
          className={cn(
            "w-52 rounded-2xl border p-3 sm:w-64",
            isPoolA
              ? "border-amber-400/70 bg-gradient-to-b from-amber-500/25 to-zinc-900/90 shadow-[0_0_60px_-12px_rgba(245,158,11,0.8)]"
              : "border-violet-400/60 bg-gradient-to-b from-violet-500/20 to-zinc-900/90 shadow-[0_0_50px_-12px_rgba(139,92,246,0.7)]",
          )}
        >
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
            size={240}
            priority
          />
        </div>

        <div>
          <p className="font-heading text-2xl font-bold tracking-tight uppercase sm:text-3xl">
            {player.name}
          </p>
          <p className="mt-0.5 text-sm text-zinc-300 tabular-nums">
            {player.rating} OVR · {player.position}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="relative z-10 mt-8 cursor-pointer text-xs font-medium tracking-wide text-zinc-400 hover:text-zinc-200"
      >
        {m.draftTapToContinue}
      </button>
    </div>
  );
}
