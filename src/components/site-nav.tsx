"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Heart,
  Monitor,
  Moon,
  Search,
  Sparkles,
  Sun,
  Trophy,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useFollowedPlayerIds } from "@/components/players/followed-players";
import { usePreferences } from "@/components/providers/preferences-provider";
import type { Locale } from "@/lib/i18n/locale";
import type { ThemePreference } from "@/lib/theme";
import { cn } from "@/lib/utils";

type NavTone = "emerald" | "amber" | "sky" | "rose";

type NavItem = {
  href: string;
  label: string;
  description: string;
  active: boolean;
  icon: typeof Users;
  tone: NavTone;
  count?: number;
};

const TONE_ICON_STYLES: Record<NavTone, string> = {
  emerald:
    "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/14 dark:text-emerald-300",
  amber:
    "border-amber-500/25 bg-amber-500/14 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
  sky: "border-sky-500/25 bg-sky-500/12 text-sky-700 dark:border-sky-400/25 dark:bg-sky-400/14 dark:text-sky-300",
  rose: "border-rose-500/25 bg-rose-500/12 text-rose-600 dark:border-rose-400/25 dark:bg-rose-400/14 dark:text-rose-300",
};

function usePrimaryNavItems(): NavItem[] {
  const pathname = usePathname();
  const { m } = usePreferences();
  const followedIds = useFollowedPlayerIds();

  const isFollowing = pathname.startsWith("/players/following");
  const isPlayers =
    (pathname === "/" || pathname.startsWith("/players")) && !isFollowing;
  const isBest = pathname.startsWith("/best");
  const isDrafts = pathname.startsWith("/drafts");

  return [
    {
      href: "/players",
      label: m.playersTitle,
      description: m.navPlayersDesc,
      active: isPlayers,
      icon: Users,
      tone: "emerald",
    },
    {
      href: "/best",
      label: m.bestNav,
      description: m.navBestDesc,
      active: isBest,
      icon: Trophy,
      tone: "amber",
    },
    {
      href: "/drafts",
      label: m.draftsNav,
      description: m.navDraftsDesc,
      active: isDrafts,
      icon: Sparkles,
      tone: "sky",
    },
    {
      href: "/players/following",
      label: m.followingNav,
      description: m.navFollowingDesc,
      active: isFollowing,
      icon: Heart,
      tone: "rose",
      count: followedIds.length,
    },
  ];
}

export function SiteNavDesktop() {
  const { m } = usePreferences();
  const items = usePrimaryNavItems();

  return (
    <nav
      aria-label={m.navPrimaryLabel}
      className="hidden items-center gap-0.5 rounded-2xl border border-border/75 bg-muted/40 p-1 md:flex"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
              item.active
                ? "bg-background text-foreground font-semibold shadow-xs dark:bg-card dark:text-amber-300"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-3.5 shrink-0",
                item.href === "/best" && item.active && "text-amber-500 dark:text-amber-300",
                item.href === "/players/following" &&
                  (item.count ?? 0) > 0 &&
                  "text-rose-500",
              )}
            />
            <span>{item.label}</span>
            {item.count !== undefined && item.count > 0 ? (
              <span className="rounded-full border border-border/80 bg-muted/70 px-1.5 text-[11px] leading-4 text-muted-foreground tabular-nums">
                {item.count}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileBottomNav({
  onOpenSearch,
}: {
  onOpenSearch: () => void;
}) {
  const pathname = usePathname();
  const { locale, setLocale, theme, setTheme, m } = usePreferences();
  const items = usePrimaryNavItems();

  const [moreOpen, setMoreOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (moreOpen) {
      setMoreOpen(false);
    }
  }

  useEffect(() => {
    if (!moreOpen) {
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMoreOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen]);

  const themeOptions: ReadonlyArray<{
    value: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: "system", label: m.themeSystemShort, icon: Monitor },
    { value: "light", label: m.themeLight, icon: Sun },
    { value: "dark", label: m.themeDark, icon: Moon },
  ];

  const localeOptions: ReadonlyArray<{ value: Locale; label: string }> = [
    { value: "vi", label: m.languageVietnamese },
    { value: "en", label: m.languageEnglish },
  ];

  return (
    <>
      {moreOpen ? (
        <div
          className="mobile-sheet-backdrop fixed inset-0 z-44 bg-black/60 backdrop-blur-[2px] md:hidden"
          role="presentation"
          onClick={() => setMoreOpen(false)}
        >
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={m.navMore}
            onClick={(event) => event.stopPropagation()}
            className="mobile-sheet-panel fixed inset-x-0 bottom-0 z-44 max-h-[84dvh] overflow-y-auto rounded-t-[26px] border-t border-border/85 bg-card/98 px-3.5 pt-2.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] shadow-[0_-24px_56px_rgb(0_0_0/0.32)] backdrop-blur-xl"
          >
            <div
              className="mx-auto mb-3 h-[5px] w-[42px] rounded-full bg-foreground/20"
              aria-hidden
            />

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenSearch();
              }}
              className="mb-4 flex h-11 w-full items-center gap-2.5 rounded-[13px] border border-border/90 bg-background/85 px-3.5 text-left text-[13px] font-medium text-muted-foreground transition-colors active:scale-[0.99]"
            >
              <Search className="size-[17px] shrink-0" aria-hidden />
              <span className="truncate">{m.quickSearchPlaceholder}</span>
            </button>

            <section className="mb-4">
              <p className="text-muted-foreground mb-2 px-1 text-[11px] font-bold tracking-wider uppercase">
                {m.navExploreHeading}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={item.active ? "page" : undefined}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "relative flex items-center gap-2.5 rounded-[15px] border p-2.5 transition-colors active:scale-[0.98]",
                        item.active
                          ? "border-primary/40 bg-primary/[0.06] dark:border-amber-400/40 dark:bg-amber-400/[0.08]"
                          : "border-border/80 bg-background/65 hover:bg-muted/60",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-[34px] shrink-0 items-center justify-center rounded-[11px] border",
                          TONE_ICON_STYLES[item.tone],
                        )}
                      >
                        <Icon className="size-[17px]" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] leading-tight font-semibold text-foreground">
                          {item.label}
                        </span>
                        <span className="text-muted-foreground mt-0.5 block truncate text-[11px] leading-tight">
                          {item.description}
                        </span>
                      </span>
                      {item.count !== undefined && item.count > 0 ? (
                        <span className="absolute -top-1.5 right-2 rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] leading-none font-bold text-white tabular-nums shadow-xs">
                          {item.count}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </section>

            <section className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-background/70 p-3">
              <p className="text-muted-foreground text-[11px] font-bold tracking-wider uppercase">
                {m.navSettingsHeading}
              </p>

              <div className="flex flex-col gap-1.5">
                <span className="text-muted-foreground text-xs font-medium">
                  {m.theme}
                </span>
                <div
                  role="group"
                  aria-label={m.theme}
                  className="grid grid-cols-3 gap-1 rounded-xl border border-border/75 bg-muted/45 p-1"
                >
                  {themeOptions.map((option) => {
                    const OptionIcon = option.icon;
                    const selected = theme === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setTheme(option.value)}
                        className={cn(
                          "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors",
                          selected
                            ? "bg-background text-foreground font-semibold shadow-xs dark:bg-card dark:text-amber-300"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <OptionIcon className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-muted-foreground text-xs font-medium">
                  {m.language}
                </span>
                <div
                  role="group"
                  aria-label={m.language}
                  className="grid grid-cols-2 gap-1 rounded-xl border border-border/75 bg-muted/45 p-1"
                >
                  {localeOptions.map((option) => {
                    const selected = locale === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setLocale(option.value)}
                        className={cn(
                          "inline-flex h-8 items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors",
                          selected
                            ? "bg-background text-foreground font-semibold shadow-xs dark:bg-card dark:text-amber-300"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      <nav
        aria-label={m.navAppLabel}
        className="fixed inset-x-0 bottom-0 z-45 grid grid-cols-5 border-t border-border/80 bg-background/92 px-1.5 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgb(0_0_0/0.07)] backdrop-blur-lg backdrop-saturate-150 dark:shadow-[0_-8px_24px_rgb(0_0_0/0.45)] md:hidden"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isHighlighted = !moreOpen && item.active;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              onClick={() => {
                if (moreOpen) {
                  setMoreOpen(false);
                }
              }}
              className={cn(
                "group grid justify-items-center gap-[3px] py-0.5 text-[11px] leading-tight font-semibold transition-colors active:scale-95",
                isHighlighted
                  ? "text-primary dark:text-amber-300"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "relative grid h-[30px] w-14 place-items-center rounded-full transition-colors duration-200",
                  isHighlighted &&
                    "bg-primary/12 text-primary dark:bg-amber-400/15 dark:text-amber-300",
                )}
              >
                <Icon
                  aria-hidden
                  className={cn(
                    "size-5 shrink-0",
                    item.href === "/players/following" &&
                      !isHighlighted &&
                      (item.count ?? 0) > 0 &&
                      "text-rose-500",
                  )}
                />
                {item.count !== undefined && item.count > 0 ? (
                  <span className="absolute -top-0.5 right-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] leading-4 font-bold text-white tabular-nums">
                    {item.count > 99 ? "99+" : item.count}
                  </span>
                ) : null}
              </span>
              <span className="max-w-full truncate px-0.5">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          aria-expanded={moreOpen}
          aria-controls="mobile-more-sheet"
          onClick={() => setMoreOpen((current) => !current)}
          className={cn(
            "group grid justify-items-center gap-[3px] py-0.5 text-[11px] leading-tight font-semibold transition-colors active:scale-95",
            moreOpen
              ? "text-primary dark:text-amber-300"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "grid h-[30px] w-14 place-items-center rounded-full transition-colors duration-200",
              moreOpen &&
                "bg-primary/12 text-primary dark:bg-amber-400/15 dark:text-amber-300",
            )}
          >
            <span
              className="mobile-menu-toggle"
              data-open={moreOpen ? "true" : "false"}
              aria-hidden
            >
              <i />
              <i />
              <i />
            </span>
          </span>
          <span className="max-w-full truncate px-0.5">{m.navMore}</span>
        </button>
      </nav>
    </>
  );
}
