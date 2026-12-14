"use client";

import { useEffect, useRef, useState } from "react";
import { DraftWalkoutCanvas } from "@/components/draft/draft-walkout-canvas";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { PlayerImage } from "@/components/players/player-image";
import { usePreferences } from "@/components/providers/preferences-provider";
import type { DraftPull } from "@/lib/draft/engine";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

type WalkoutStage =
  | "book"
  | "tunnel-entry"
  | "tunnel-flag"
  | "tunnel-pos"
  | "tunnel-club"
  | "stadium-reveal"
  | "settled";

const BOOK_FULL_MS = 2300;
const BOOK_POOL_C_MS = 1150;
const TUNNEL_TOTAL_MS = 4550;

const LIGHT_SHAFT_ANGLES = [-328, -268, -215, -155, -108, -42];

function LeatherDraftBook({
  isGold,
  durationMs,
}: {
  isGold: boolean;
  durationMs: number;
}) {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0e0c0a] via-[#171310] to-[#080706]">
      {/* Dark wooden desk diagonal light sheen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: isGold
            ? "radial-gradient(ellipse at 52% 45%, rgba(251, 191, 36, 0.16), transparent 62%)"
            : "radial-gradient(ellipse at 52% 45%, rgba(203, 213, 225, 0.14), transparent 62%)",
        }}
      />

      {/* 3D Angled Leather Contract Folder */}
      <div
        className="wo-book-camera relative h-[270px] w-[205px] sm:h-[360px] sm:w-[272px]"
        style={{ "--wo-book-dur": `${durationMs}ms` } as React.CSSProperties}
      >
        {/* Inner glowing pages + light beam when cover lifts */}
        <div
          className={cn(
            "absolute inset-0 overflow-hidden rounded-r-xl rounded-l-[3px] border shadow-2xl",
            isGold
              ? "border-amber-300/70 bg-gradient-to-br from-amber-100 via-yellow-200 to-amber-500"
              : "border-slate-200/70 bg-gradient-to-br from-white via-sky-100 to-slate-300",
          )}
        >
          <div
            className={cn(
              "wo-book-seam-glow absolute inset-0 rounded-full blur-2xl",
              isGold
                ? "bg-gradient-to-tr from-amber-400 via-yellow-200 to-white"
                : "bg-gradient-to-tr from-sky-300 via-white to-slate-100",
            )}
            style={{ "--wo-book-dur": `${durationMs}ms` } as React.CSSProperties}
          />
        </div>

        {/* Front Leather Cover (hinges open around left spine) */}
        <div
          className={cn(
            "wo-book-cover absolute inset-0 flex flex-col items-center justify-center rounded-r-xl rounded-l-[3px] border shadow-[18px_28px_45px_rgba(0,0,0,0.85)]",
            isGold
              ? "border-amber-400/50 bg-gradient-to-br from-[#3c2718] via-[#26180f] to-[#140c07]"
              : "border-slate-300/45 bg-gradient-to-br from-[#2a2f3a] via-[#1b1f27] to-[#0f1117]",
          )}
          style={{ "--wo-book-dur": `${durationMs}ms` } as React.CSSProperties}
        >
          {/* Spine crease */}
          <div
            aria-hidden
            className="absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/70 via-white/10 to-transparent"
          />

          {/* Subtle stitched inset border */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-2.5 rounded-r-lg border border-dashed",
              isGold ? "border-amber-400/25" : "border-slate-300/20",
            )}
          />

          {/* Metallic Corner Clasps (top-right & bottom-right) */}
          <span
            aria-hidden
            className={cn(
              "absolute top-0 right-0 h-8 w-8 rounded-tr-xl border-t-[3px] border-r-[3px]",
              isGold
                ? "border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                : "border-slate-200 shadow-[0_0_12px_rgba(226,232,240,0.5)]",
            )}
          />
          <span
            aria-hidden
            className={cn(
              "absolute right-0 bottom-0 h-8 w-8 rounded-br-xl border-r-[3px] border-b-[3px]",
              isGold
                ? "border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.6)]"
                : "border-slate-200 shadow-[0_0_12px_rgba(226,232,240,0.5)]",
            )}
          />

          {/* Center Embossed FC Triangle Emblem */}
          <div className="relative -mt-8 flex flex-col items-center">
            <svg
              viewBox="0 0 120 105"
              className={cn(
                "w-20 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)] sm:w-28",
                isGold ? "text-amber-300" : "text-slate-200",
              )}
              aria-hidden
            >
              <defs>
                <linearGradient
                  id={isGold ? "wo-emblem-gold" : "wo-emblem-silver"}
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop offset="0%" stopColor={isGold ? "#fef08a" : "#ffffff"} />
                  <stop offset="50%" stopColor={isGold ? "#f59e0b" : "#cbd5e1"} />
                  <stop offset="100%" stopColor={isGold ? "#b45309" : "#64748b"} />
                </linearGradient>
              </defs>
              <polygon
                points="6,10 114,10 60,98"
                fill="none"
                stroke={`url(#${isGold ? "wo-emblem-gold" : "wo-emblem-silver"})`}
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <polygon
                points="20,20 100,20 60,84"
                fill={`url(#${isGold ? "wo-emblem-gold" : "wo-emblem-silver"})`}
                fillOpacity="0.16"
              />
              <text
                x="60"
                y="49"
                textAnchor="middle"
                fill={`url(#${isGold ? "wo-emblem-gold" : "wo-emblem-silver"})`}
                fontSize="24"
                fontWeight="900"
                fontFamily="var(--font-card), sans-serif"
                letterSpacing="1"
              >
                FC
              </text>
            </svg>
          </div>
        </div>

        {/* Fountain pen resting beside folder on right */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute -right-12 bottom-6 hidden h-2.5 w-28 -rotate-[32deg] rounded-full shadow-lg sm:block",
            isGold
              ? "bg-gradient-to-r from-zinc-950 via-zinc-800 to-amber-300"
              : "bg-gradient-to-r from-zinc-950 via-zinc-800 to-slate-300",
          )}
        />
      </div>

      {/* Bright light flash at end of cover opening */}
      <div
        aria-hidden
        className={cn(
          "wo-book-flash pointer-events-none absolute inset-0",
          isGold
            ? "bg-gradient-to-b from-amber-50 via-white to-amber-100"
            : "bg-white",
        )}
        style={{ "--wo-book-dur": `${durationMs}ms` } as React.CSSProperties}
      />
    </div>
  );
}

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
  const [stage, setStage] = useState<WalkoutStage>("book");
  const [showWhiteout, setShowWhiteout] = useState(false);
  const tunnelProgressRef = useRef(0);

  const isFullWalkout = Boolean(pull && player && (pull.pool === "A" || pull.pool === "B"));
  const isGold = pull?.pool === "A";

  // Drive deterministic choreography timers whenever a new pull starts
  useEffect(() => {
    if (!pull) return;

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    let rafId = 0;

    if (!isFullWalkout) {
      // Pool C: quick silver book opening, then close straight to result card(s)
      timers.push(setTimeout(() => onClose(), BOOK_POOL_C_MS));
      return () => {
        for (const t of timers) clearTimeout(t);
      };
    }

    // Pool A (gold) & Pool B (silver): full 3-stage FCMHub choreography
    const tunnelStartedAt = performance.now() + BOOK_FULL_MS;
    const tickProgress = (now: number) => {
      if (now >= tunnelStartedAt) {
        const p = Math.min(1, (now - tunnelStartedAt) / TUNNEL_TOTAL_MS);
        tunnelProgressRef.current = p;
        if (p >= 1) return;
      } else {
        tunnelProgressRef.current = 0;
      }
      rafId = window.requestAnimationFrame(tickProgress);
    };
    rafId = window.requestAnimationFrame(tickProgress);

    timers.push(setTimeout(() => setStage("tunnel-entry"), BOOK_FULL_MS));
    timers.push(setTimeout(() => setStage("tunnel-flag"), BOOK_FULL_MS + 450));
    timers.push(setTimeout(() => setStage("tunnel-pos"), BOOK_FULL_MS + 1800));
    timers.push(setTimeout(() => setStage("tunnel-club"), BOOK_FULL_MS + 3050));
    timers.push(
      setTimeout(() => {
        setShowWhiteout(true);
      }, BOOK_FULL_MS + 4250),
    );
    timers.push(
      setTimeout(() => {
        setStage("stadium-reveal");
      }, BOOK_FULL_MS + TUNNEL_TOTAL_MS),
    );
    timers.push(
      setTimeout(() => {
        setStage("settled");
        setShowWhiteout(false);
      }, BOOK_FULL_MS + TUNNEL_TOTAL_MS + 750),
    );

    return () => {
      for (const t of timers) clearTimeout(t);
      window.cancelAnimationFrame(rafId);
    };
  }, [pull, isFullWalkout, onClose]);

  useEffect(() => {
    if (!pull) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (isFullWalkout && stage !== "settled" && stage !== "stadium-reveal") {
          setShowWhiteout(false);
          setStage("settled");
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pull, isFullWalkout, stage, onClose]);

  if (!pull) {
    return null;
  }

  const handleBackdropClick = () => {
    if (!isFullWalkout) {
      onClose();
      return;
    }
    if (stage !== "settled" && stage !== "stadium-reveal") {
      // Clicking early jumps straight to Stage 3 settled card reveal + fireworks (matching FCMHub)
      setShowWhiteout(false);
      setStage("settled");
      return;
    }
    onClose();
  };

  const displayName = player ? cardDisplayName(player) : undefined;
  const inTunnel =
    stage === "tunnel-entry" ||
    stage === "tunnel-flag" ||
    stage === "tunnel-pos" ||
    stage === "tunnel-club";
  const inStadium = stage === "stadium-reveal" || stage === "settled";
  const hasFlag = Boolean(player?.availableImageKinds.includes("flag"));
  const hasClub = Boolean(player?.availableImageKinds.includes("club"));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.draftsTitle}
      onClick={handleBackdropClick}
      className="wo-overlay-in fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden bg-black text-white select-none"
    >
      {/* Top-Right Skip Pill (always exits straight to results grid) */}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        className="absolute top-4 right-4 z-30 inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/55 px-4 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
      >
        {m.draftSkipWalkout}
      </button>

      {/* STAGE 1: Silver / Gold Contract Book Opening */}
      {stage === "book" ? (
        <LeatherDraftBook
          isGold={isGold}
          durationMs={isFullWalkout ? BOOK_FULL_MS : BOOK_POOL_C_MS}
        />
      ) : null}

      {/* STAGE 2: 3D Stadium Tunnel + Nation Flag -> Position -> Club Crest + Flames */}
      {inTunnel && player ? (
        <div className="relative flex h-full w-full items-center justify-center">
          <DraftWalkoutCanvas
            phase="tunnel"
            isGold={isGold}
            tunnelProgressRef={tunnelProgressRef}
          />

          {/* Step 2a: Nation Flag */}
          {stage === "tunnel-flag" ? (
            <div
              key="flag"
              className="wo-step-reveal relative z-10 flex flex-col items-center justify-center"
              style={{ "--wo-step-dur": "1300ms" } as React.CSSProperties}
            >
              {hasFlag ? (
                <PlayerImage
                  id={player.id}
                  kind="flag"
                  alt={player.nationName ?? ""}
                  width={160}
                  height={160}
                  className="h-24 w-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)] sm:h-32"
                />
              ) : (
                <span className="font-heading text-3xl font-black tracking-widest text-white uppercase drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)] sm:text-5xl">
                  {player.nationName ?? "—"}
                </span>
              )}
            </div>
          ) : null}

          {/* Step 2b: Position */}
          {stage === "tunnel-pos" ? (
            <div
              key="pos"
              className="wo-step-reveal relative z-10 flex items-center justify-center"
              style={{ "--wo-step-dur": "1200ms" } as React.CSSProperties}
            >
              <span className="font-heading text-7xl leading-none font-black tracking-tight text-white uppercase drop-shadow-[0_10px_30px_rgba(0,0,0,0.92)] sm:text-9xl">
                {player.position ?? "—"}
              </span>
            </div>
          ) : null}

          {/* Step 2c: Club / Icon / Hero Crest */}
          {stage === "tunnel-club" ? (
            <div
              key="club"
              className="wo-step-reveal relative z-10 flex flex-col items-center justify-center"
              style={{ "--wo-step-dur": "1300ms" } as React.CSSProperties}
            >
              {hasClub ? (
                <PlayerImage
                  id={player.id}
                  kind="club"
                  alt={player.clubName ?? ""}
                  width={180}
                  height={180}
                  className="h-28 w-28 object-contain drop-shadow-[0_12px_32px_rgba(0,0,0,0.9)] sm:h-40 sm:w-40"
                />
              ) : (
                <span className="font-heading text-3xl font-black tracking-wider text-white uppercase drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)] sm:text-5xl">
                  {player.clubName ?? "FC"}
                </span>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* STAGE 3: Night Stadium Podium + Card Pop + Sky Fireworks + Confetti */}
      {inStadium && player ? (
        <div className="relative flex h-full w-full items-center justify-center">
          <DraftWalkoutCanvas
            phase="stadium"
            isGold={isGold}
            tunnelProgressRef={tunnelProgressRef}
          />

          {/* 6 Rotating Light Shafts radiating behind card */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          >
            {LIGHT_SHAFT_ANGLES.map((angle, idx) => (
              <span
                key={angle}
                className="wo-shaft absolute bottom-1/2 h-[65vh] w-16 bg-gradient-to-t from-amber-200/70 via-white/30 to-transparent blur-md sm:w-24"
                style={
                  {
                    "--wo-angle": `${angle}deg`,
                    "--wo-delay": `${idx * 55}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* Center Card Pop */}
          <div className="wo-card-pop relative z-10 flex flex-col items-center">
            <div className="w-52 drop-shadow-[0_20px_48px_rgba(0,0,0,0.85)] sm:w-64">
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
                size={256}
                priority
              />
            </div>
          </div>

          {/* Bottom Settled Prompt Bar ("Chạm để tiếp tục") */}
          {stage === "settled" ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center bg-gradient-to-t from-black/80 via-black/40 to-transparent py-4">
              <span className="wo-prompt-blink text-xs font-medium tracking-wide text-zinc-200 sm:text-sm">
                {m.draftTapToContinue}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Whiteout transition flash between Tunnel and Stadium */}
      {showWhiteout ? (
        <div
          aria-hidden
          className="wo-whiteout pointer-events-none absolute inset-0 z-20 bg-white"
        />
      ) : null}
    </div>
  );
}
