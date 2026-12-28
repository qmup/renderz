'use client';

import Link from 'next/link';
import { LayoutGrid, List, SlidersHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { CatalogNotice } from '@/components/catalog-notice';
import { PlayerFilters } from '@/components/players/player-filters';
import { PlayerCardArt } from '@/components/players/player-card-art';
import { PlayerList } from '@/components/players/player-list';
import { PlayerPagination } from '@/components/players/player-pagination';
import { ProgramQuickNav } from '@/components/players/program-quick-nav';
import { usePreferences } from '@/components/providers/preferences-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cardDisplayName } from '@/lib/domain/player';
import type { PlayerListQuery, PlayerListResult } from '@/lib/domain/query';
import {
  countPlayerListFilters,
  playerListQueryFromSearchParams,
  playerListQueryIsFiltered,
  playerListQueryToSearchParams,
} from '@/lib/domain/query';
import { usePlayerList } from '@/lib/query/hooks';
import { cn } from '@/lib/utils';

function queryFromSearch(search: string): PlayerListQuery {
  return playerListQueryFromSearchParams(new URLSearchParams(search));
}

function listingSearch(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('view');
  return params.toString();
}

export function PlayersBrowser({
  initial,
  initialSearch,
}: {
  initial: PlayerListResult;
  initialSearch: string;
}) {
  const router = useRouter();
  const { m } = usePreferences();
  const [search, setSearch] = useState(initialSearch);
  const query = useMemo(() => queryFromSearch(search), [search]);
  const fetchSearch = useMemo(() => listingSearch(search), [search]);
  const [, startTransition] = useTransition();
  const listQuery = usePlayerList(
    fetchSearch,
    fetchSearch === listingSearch(initialSearch) ? initial : undefined,
  );
  const matchesInitial = fetchSearch === listingSearch(initialSearch);
  const freshList = listQuery.isPlaceholderData ? undefined : listQuery.data;
  const data = freshList ?? (matchesInitial ? initial : undefined);
  const showListSkeleton =
    !listQuery.isError && (listQuery.isPlaceholderData || !data);
  const [searchDraft, setSearchDraft] = useState(query.q);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const queryRef = useRef(query);
  queryRef.current = query;

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const current = queryRef.current;
      if (searchDraft === current.q) {
        return;
      }
      replaceQuery({ ...current, q: searchDraft, page: 1 });
    }, 250);
    return () => window.clearTimeout(handle);
    // replaceQuery is stable enough via queryRef; debounce only on draft
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  function replaceQuery(next: PlayerListQuery) {
    const qs = playerListQueryToSearchParams(next).toString();
    setSearch(qs);
    startTransition(() => {
      router.replace(qs ? `/players?${qs}` : '/players');
    });
  }

  const facets = data?.facets;
  const totalPages = Math.max(
    1,
    Math.ceil((data?.total ?? 0) / query.pageSize),
  );
  const filterCount = countPlayerListFilters(query);
  const filtered = playerListQueryIsFiltered({ ...query, q: searchDraft });

  const filterProps = {
    query,
    searchDraft,
    facets,
    onSearchDraft: setSearchDraft,
    onReplaceQuery: replaceQuery,
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <ProgramQuickNav
        programs={facets?.programs ?? initial.facets.programs}
        selectedProgramIds={query.filters.programIds}
        onSelectProgram={(programId) =>
          replaceQuery({
            ...query,
            q: searchDraft,
            page: 1,
            filters: {
              ...query.filters,
              programIds: programId ? [programId] : [],
            },
          })
        }
      />

      <div className="flex flex-col gap-4 sm:gap-6 lg:flex-row">
      <div className="bg-background/95 sticky top-14 z-20 -mx-4 flex items-center gap-2 border-b border-border/70 px-4 py-2.5 backdrop-blur-sm md:top-[60px] lg:hidden">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="mobile-player-search">
            {m.search}
          </label>
          <Input
            id="mobile-player-search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={m.searchPlayers}
            autoComplete="off"
            className="h-10"
          />
        </div>
        <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
          <SheetTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0 gap-1.5 px-3"
            >
              <SlidersHorizontal />
              <span>{m.filter}</span>
              {filterCount > 0 ? (
                <Badge variant="secondary" className="ml-0.5 tabular-nums">
                  {filterCount}
                </Badge>
              ) : null}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-[min(100%,20rem)] overflow-y-auto"
          >
            <SheetHeader>
              <SheetTitle>{m.filters}</SheetTitle>
            </SheetHeader>
            {mobileFiltersOpen ? (
              <div className="px-4 pb-6">
                <PlayerFilters idPrefix="sheet" {...filterProps} />
              </div>
            ) : null}
          </SheetContent>
        </Sheet>
      </div>

      <aside className="hidden w-64 shrink-0 lg:block">
        <PlayerFilters idPrefix="desktop" includeSearch {...filterProps} />
      </aside>

      <section className="min-w-0 flex-1">
        {listQuery.isError ? (
          <CatalogNotice title={m.catalogLoadError} tone="danger">
            {m.catalogLoadErrorBody}
          </CatalogNotice>
        ) : null}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-3">
          <p className="text-muted-foreground text-sm tabular-nums">
            {data && !showListSkeleton ? m.playerCount(data.total) : '\u00a0'}
          </p>
          <div className="flex items-center gap-2">
            <AuctionableToggle
              checked={query.filters.auctionable === true}
              onChange={(checked) =>
                replaceQuery({
                  ...query,
                  q: searchDraft,
                  page: 1,
                  filters: {
                    ...query.filters,
                    auctionable: checked ? true : undefined,
                  },
                })
              }
            />
            <ViewSwitch
              view={query.view}
              onChange={(view) =>
                replaceQuery({ ...query, q: searchDraft, view })
              }
            />
          </div>
        </div>
        {showListSkeleton ? (
          <ListingSkeleton view={query.view} />
        ) : data ? (
          <>
            {data.total === 0 ? (
              <EmptyCatalog filtered={filtered} />
            ) : (
              <>
                {query.view === 'grid' ? (
                  <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {data.items.map((player, index) => (
                      <li key={player.id}>
                        <PlayerGridLink player={player} priority={index < 2} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <PlayerList players={data.items} />
                )}
                <PlayerPagination
                  page={data.page}
                  pageSize={query.pageSize}
                  total={data.total}
                  totalPages={totalPages}
                  onPageChange={(page) =>
                    replaceQuery({ ...query, q: searchDraft, page })
                  }
                  onPageSizeChange={(pageSize, page) =>
                    replaceQuery({ ...query, q: searchDraft, pageSize, page })
                  }
                />
              </>
            )}
          </>
        ) : null}
      </section>
      </div>
    </div>
  );
}

function PlayerGridLink({
  player,
  priority = false,
}: {
  player: PlayerListResult['items'][number];
  priority?: boolean;
}) {
  return (
    <Link
      href={`/players/${player.id}`}
      aria-label={player.name}
      className="hover:bg-muted/60 block"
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
        size={171}
        priority={priority}
      />
    </Link>
  );
}

function AuctionableToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { m } = usePreferences();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex h-10 items-center gap-2 rounded-lg border px-2.5 text-sm font-medium transition-colors sm:h-8',
        'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        checked ? 'border-primary/60 bg-primary/10' : 'hover:bg-muted/70',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-primary' : 'bg-input',
        )}
      >
        <span
          className={cn(
            'block size-3 rounded-full bg-background shadow-sm transition-transform',
            checked ? 'translate-x-3.5' : 'translate-x-0.5',
          )}
        />
      </span>
      <span>{m.auctionableOnly}</span>
    </button>
  );
}

function ViewSwitch({
  view,
  onChange,
}: {
  view: PlayerListQuery['view'];
  onChange: (view: PlayerListQuery['view']) => void;
}) {
  const { m } = usePreferences();
  return (
    <div
      className="flex items-center rounded-lg border p-0.5"
      role="group"
      aria-label={m.listingView}
    >
      <Button
        type="button"
        size="icon-sm"
        className="size-9 sm:size-7"
        variant={view === 'list' ? 'secondary' : 'ghost'}
        aria-pressed={view === 'list'}
        aria-label={m.listView}
        onClick={() => onChange('list')}
      >
        <List />
      </Button>
      <Button
        type="button"
        size="icon-sm"
        className="size-9 sm:size-7"
        variant={view === 'grid' ? 'secondary' : 'ghost'}
        aria-pressed={view === 'grid'}
        aria-label={m.gridView}
        onClick={() => onChange('grid')}
      >
        <LayoutGrid />
      </Button>
    </div>
  );
}

function ListingSkeleton({ view }: { view: PlayerListQuery['view'] }) {
  const { m } = usePreferences();
  if (view === 'grid') {
    return (
      <div
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        aria-busy="true"
        aria-label={m.loadingPlayers}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <Skeleton key={index} className="aspect-square w-full" />
        ))}
      </div>
    );
  }
  return (
    <div
      className="overflow-hidden rounded-xl border"
      aria-busy="true"
      aria-label={m.loadingPlayers}
    >
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="flex min-h-[104px] items-center gap-2 border-b border-border px-2 last:border-b-0"
        >
          <Skeleton className="size-16 shrink-0 rounded-md md:size-[85px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyCatalog({ filtered }: { filtered: boolean }) {
  const { m } = usePreferences();
  return (
    <div className="rounded-xl border border-dashed px-6 py-12 text-center">
      <p className="font-medium">
        {filtered ? m.emptyFiltered : m.emptyCatalog}
      </p>
      <p className="text-muted-foreground mt-1 text-sm">
        {filtered ? (
          m.emptyFilteredHint
        ) : (
          <>
            {m.emptySeedBefore} <code className="text-foreground">npm run seed</code>
            {m.emptySeedMiddle}{' '}
            <code className="text-foreground">npm run ingest sync</code>
            {m.emptySeedAfter}
          </>
        )}
      </p>
    </div>
  );
}
