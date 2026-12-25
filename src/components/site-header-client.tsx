"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Search, Sun } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { HeaderControls } from "@/components/header-controls";
import { usePreferences } from "@/components/providers/preferences-provider";
import { QuickSearchModal } from "@/components/quick-search-modal";
import { MobileBottomNav, SiteNavDesktop } from "@/components/site-nav";
import { cn } from "@/lib/utils";

function BrandMark() {
  return (
    <span
      aria-hidden
      className="relative flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-primary/25 bg-gradient-to-br from-primary/15 via-primary/8 to-transparent text-primary shadow-xs dark:border-amber-400/35 dark:from-amber-400/18 dark:via-amber-400/8 dark:text-amber-300"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-[18px]"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2.75 5 5.6v5.75c0 4.55 2.95 8.65 7 9.9 4.05-1.25 7-5.35 7-9.9V5.6L12 2.75Z" />
        <path d="M8.75 9.25h6.5M8.75 13h4.5" />
      </svg>
    </span>
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function SiteHeaderClient({
  catalogUpdateSlot,
}: {
  catalogUpdateSlot?: ReactNode;
}) {
  const pathname = usePathname();
  const { locale, setLocale, setTheme, m } = usePreferences();
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const isPlayersIndex = pathname === "/" || pathname === "/players";
  const showMobileSearchPill = !isPlayersIndex;

  useEffect(() => {
    const syncScroll = () => {
      const next = window.scrollY > 8;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    return () => window.removeEventListener("scroll", syncScroll);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleQuickTheme() {
    const currentlyDark = document.documentElement.classList.contains("dark");
    setTheme(currentlyDark ? "light" : "dark");
  }

  function toggleQuickLocale() {
    setLocale(locale === "vi" ? "en" : "vi");
  }

  return (
    <>
      <header
        className={cn(
          "site-hdr-hairline sticky top-0 z-30 border-b backdrop-blur-md backdrop-saturate-150 transition-colors duration-200",
          scrolled
            ? "border-border bg-background/88 shadow-xs"
            : "border-border/60 bg-background/95",
        )}
      >
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2.5 px-3.5 md:h-[60px] md:gap-4 md:px-4">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <Link
              href="/players"
              aria-label={m.brand}
              className="flex min-w-0 shrink-0 items-center gap-2"
            >
              <BrandMark />
              <span
                className={cn(
                  "font-heading truncate text-sm font-semibold tracking-tight",
                  showMobileSearchPill && "hidden md:inline",
                )}
              >
                {m.brand}
              </span>
              <span className="shrink-0 rounded-[6px] bg-[#da251d] px-1.5 py-[3px] text-[10px] leading-none font-extrabold tracking-wide text-[#ffde00]">
                VN
              </span>
            </Link>
            <SiteNavDesktop />
          </div>

          {showMobileSearchPill ? (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={m.search}
              className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-border/80 bg-background/75 px-3 text-left text-[13px] font-medium text-muted-foreground transition-colors active:scale-[0.99] md:hidden"
            >
              <Search className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{m.search}</span>
            </button>
          ) : null}

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={m.search}
              title={`${m.search} (/)`}
              className="hidden h-9 items-center gap-2 rounded-xl border border-border/80 bg-background/70 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground md:inline-flex lg:px-3"
            >
              <Search className="size-3.5 shrink-0" aria-hidden />
              <span className="hidden lg:inline">{m.search}</span>
              <kbd className="hidden rounded border border-border/80 bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground lg:inline-flex">
                /
              </kbd>
            </button>

            <div className="flex items-center gap-1.5 md:hidden">
              <button
                type="button"
                onClick={toggleQuickTheme}
                aria-label={m.toggleTheme}
                className="inline-flex size-9 items-center justify-center rounded-[11px] border border-border/80 bg-foreground/[0.03] text-foreground transition-colors hover:bg-muted/70 active:scale-95"
              >
                <Sun className="hidden size-[17px] dark:block" aria-hidden />
                <Moon className="size-[17px] dark:hidden" aria-hidden />
              </button>
              <button
                type="button"
                onClick={toggleQuickLocale}
                aria-label={m.languageButton(
                  locale === "vi" ? m.languageVietnamese : m.languageEnglish,
                )}
                className="inline-flex size-9 items-center justify-center rounded-[11px] border border-border/80 bg-foreground/[0.03] text-[11px] font-bold tracking-wide text-foreground transition-colors hover:bg-muted/70 active:scale-95"
              >
                {locale === "vi" ? "VI" : "EN"}
              </button>
            </div>

            <div className="hidden items-center md:flex">
              <HeaderControls />
            </div>

            {catalogUpdateSlot}
          </div>
        </div>
      </header>

      <MobileBottomNav onOpenSearch={() => setSearchOpen(true)} />
      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
