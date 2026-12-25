"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Heart,
  Loader2,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { usePreferences } from "@/components/providers/preferences-provider";
import { programEventLabel } from "@/lib/catalog/programs";
import { cardDisplayName, type PlayerSummary } from "@/lib/domain/player";
import { cn } from "@/lib/utils";

const QUICK_LINKS = [
  {
    href: "/players",
    icon: Users,
    key: "players" as const,
    tint: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/14 dark:text-emerald-300",
  },
  {
    href: "/best",
    icon: Trophy,
    key: "best" as const,
    tint: "bg-amber-500/14 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  },
  {
    href: "/drafts",
    icon: Sparkles,
    key: "drafts" as const,
    tint: "bg-sky-500/14 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
  },
  {
    href: "/players/following",
    icon: Heart,
    key: "following" as const,
    tint: "bg-rose-500/14 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300",
  },
];

export function QuickSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }
  return <QuickSearchDialog onClose={onClose} />;
}

function QuickSearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { m } = usePreferences();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlayerSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const trimmed = query.trim();

  useEffect(() => {
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          pageSize: "8",
          sort: "rating_desc",
        });
        const response = await fetch(`/api/players?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Search failed");
        }
        const data = (await response.json()) as {
          items?: PlayerSummary[];
          total?: number;
        };
        if (!controller.signal.aborted) {
          setResults(data.items ?? []);
          setTotal(data.total ?? 0);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!controller.signal.aborted) {
          setResults([]);
          setTotal(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed) {
      return;
    }
    onClose();
    router.push(`/players?q=${encodeURIComponent(trimmed)}`);
  }

  const shortcutLabels = {
    players: m.playersTitle,
    best: m.bestNav,
    drafts: m.draftsNav,
    following: m.followingNav,
  };

  return (
    <div
      className="mobile-sheet-backdrop fixed inset-0 z-[60] flex items-start justify-center bg-black/65 px-3 pt-[7vh] pb-4 backdrop-blur-sm sm:px-4 sm:pt-[10vh]"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={m.search}
        onClick={(event) => event.stopPropagation()}
        className="mobile-sheet-panel flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-[22px] border border-border bg-card shadow-2xl dark:border-amber-400/25"
      >
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-b border-border/80 px-3.5 py-3"
        >
          <Search
            className="text-muted-foreground size-[18px] shrink-0"
            aria-hidden
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => {
              const next = event.target.value;
              setQuery(next);
              if (!next.trim()) {
                setResults([]);
                setTotal(0);
                setLoading(false);
              }
            }}
            placeholder={m.quickSearchPlaceholder}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {loading ? (
            <Loader2
              className="text-muted-foreground size-4 shrink-0 animate-spin"
              aria-hidden
            />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
                setTotal(0);
                setLoading(false);
                inputRef.current?.focus();
              }}
              aria-label={m.close}
              className="text-muted-foreground hover:text-foreground inline-flex size-7 items-center justify-center rounded-lg hover:bg-muted"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label={m.close}
            className="text-muted-foreground hover:text-foreground inline-flex h-7 items-center justify-center rounded-lg border border-border/80 bg-muted/50 px-2 text-[11px] font-semibold"
          >
            <span className="hidden sm:inline">Esc</span>
            <X className="size-3.5 sm:hidden" aria-hidden />
          </button>
        </form>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {!trimmed ? (
            <div className="flex flex-col gap-3">
              <p className="text-muted-foreground px-1 text-xs">
                {m.quickSearchEmptyHint}
              </p>
              <div className="flex flex-col gap-1.5">
                <p className="text-muted-foreground px-1 text-[11px] font-semibold tracking-wider uppercase">
                  {m.quickSearchShortcuts}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onClose}
                        className="flex items-center gap-2.5 rounded-xl border border-border/75 bg-background/70 p-2.5 text-sm font-semibold transition-colors hover:bg-muted/70"
                      >
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
                            item.tint,
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <span className="truncate">
                          {shortcutLabels[item.key]}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : results.length > 0 ? (
            <div className="flex flex-col gap-1">
              <ul className="flex flex-col gap-1">
                {results.map((player) => {
                  const program = player.programId
                    ? programEventLabel(player.programId)
                    : undefined;
                  return (
                    <li key={player.id}>
                      <Link
                        href={`/players/${player.id}`}
                        onClick={onClose}
                        className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted/70"
                      >
                        <div className="w-[42px] shrink-0">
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
                            size={42}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {player.name}
                          </p>
                          <p className="text-muted-foreground truncate text-xs">
                            <span className="font-semibold text-foreground/85 tabular-nums">
                              {player.rating}
                            </span>
                            {player.position ? ` · ${player.position}` : ""}
                            {program ? ` · ${program}` : ""}
                          </p>
                        </div>
                        <ArrowRight
                          className="text-muted-foreground size-4 shrink-0"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <Link
                href={`/players?q=${encodeURIComponent(trimmed)}`}
                onClick={onClose}
                className="mt-1 flex items-center justify-between rounded-xl border border-border/75 bg-muted/40 px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <span className="truncate">{m.quickSearchViewAll(trimmed)}</span>
                <span className="text-muted-foreground ml-2 shrink-0 tabular-nums">
                  {total > 0 ? total : ""}
                </span>
              </Link>
            </div>
          ) : loading ? (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-10 text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              <span>{m.loadingPlayers}</span>
            </div>
          ) : (
            <div className="py-10 text-center">
              <p className="text-muted-foreground text-sm">
                {m.quickSearchNoResults}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
