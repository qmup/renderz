'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatProgramFacetLabel,
  quickNavProgramFacets,
} from '@/components/players/player-filter-shared';
import { usePreferences } from '@/components/providers/preferences-provider';
import { programLogoSrc } from '@/lib/catalog/programs';
import type { FacetValue } from '@/lib/domain/query';
import { cn } from '@/lib/utils';

export function ProgramQuickNav({
  programs,
  selectedProgramIds,
  onSelectProgram,
}: {
  programs: readonly FacetValue[];
  selectedProgramIds: readonly string[];
  onSelectProgram: (programId: string | null) => void;
}) {
  const { m } = usePreferences();
  const scrollRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const items = useMemo(() => quickNavProgramFacets(programs), [programs]);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    updateScrollEdges();
    el.addEventListener('scroll', updateScrollEdges, { passive: true });
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollEdges);
      observer.disconnect();
    };
  }, [items, updateScrollEdges]);

  const activeSingleProgram =
    selectedProgramIds.length === 1 ? selectedProgramIds[0] : null;
  const isAllActive = selectedProgramIds.length === 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !activeSingleProgram) {
      return;
    }
    const target = el.querySelector<HTMLElement>(
      `[data-program-id="${CSS.escape(activeSingleProgram)}"]`,
    );
    target?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [activeSingleProgram]);

  function scrollByDirection(direction: -1 | 1) {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    el.scrollBy({
      left: direction * Math.max(240, Math.round(el.clientWidth * 0.6)),
      behavior: 'smooth',
    });
  }

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="relative border-b border-border/75">
      {canScrollLeft ? (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden items-center bg-gradient-to-r from-background via-background/90 to-transparent pr-5 md:flex">
          <button
            type="button"
            aria-label={m.previousPage}
            onClick={() => scrollByDirection(-1)}
            className="pointer-events-auto inline-flex size-7 items-center justify-center rounded-full border border-border/80 bg-background/95 text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      <nav
        ref={scrollRef}
        aria-label={m.programQuickNavLabel}
        className="no-scrollbar flex items-center gap-1 overflow-x-auto"
      >
        <button
          type="button"
          aria-pressed={isAllActive}
          onClick={() => onSelectProgram(null)}
          className={cn(
            'relative inline-flex shrink-0 items-center gap-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset',
            isAllActive
              ? 'font-semibold text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-primary dark:text-amber-300 dark:after:bg-amber-400'
              : 'font-medium text-muted-foreground hover:text-foreground',
          )}
        >
          <span>{m.allPlayers}</span>
        </button>

        {items.map((option) => {
          const active = activeSingleProgram === option.value;
          const label = formatProgramFacetLabel(option.value);
          const logoSrc = programLogoSrc(option.value);
          return (
            <button
              key={option.value}
              type="button"
              data-program-id={option.value}
              aria-pressed={active}
              onClick={() => onSelectProgram(active ? null : option.value)}
              className={cn(
                'relative inline-flex shrink-0 items-center gap-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset',
                active
                  ? 'font-semibold text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-primary dark:text-amber-300 dark:after:bg-amber-400'
                  : 'font-medium text-muted-foreground hover:text-foreground',
              )}
            >
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt=""
                  aria-hidden
                  className="size-5 shrink-0 object-contain"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : null}
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {canScrollRight ? (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden items-center bg-gradient-to-l from-background via-background/90 to-transparent pl-5 md:flex">
          <button
            type="button"
            aria-label={m.nextPage}
            onClick={() => scrollByDirection(1)}
            className="pointer-events-auto inline-flex size-7 items-center justify-center rounded-full border border-border/80 bg-background/95 text-muted-foreground shadow-xs transition-colors hover:bg-muted hover:text-foreground"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
