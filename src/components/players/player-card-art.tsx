'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef } from 'react';
import { CardLoopCanvas } from '@/components/players/card-loop-canvas';
import { PlayerImage } from '@/components/players/player-image';
import { RankSpriteIcon } from '@/components/players/rank-sprite-icon';
import { usePreferences } from '@/components/providers/preferences-provider';
import {
  FM23_CARD_SIZE,
  FM23_LAYOUT,
  FM23_NAME_TRANSFORM,
  fm23BadgeLayout,
  fm23BoxStyle,
  fm23Cqw,
  fm23Pct,
  fm23RankLayout,
} from '@/lib/catalog/card-layout';
import { cardOvrColors } from '@/lib/catalog/card-name-color';
import {
  cardLoopMaxFramesFromKind,
  findCardLoopKind,
  playStyleImageKind,
  sortPlayStylesByLevelDesc,
  type CardPlayStyle,
  type PlayerImageKind,
} from '@/lib/domain/player';
import { formatCoinAmount } from '@/lib/display';
import { cn } from '@/lib/utils';

export type CardPositionRankBadge = {
  position: string;
  rank: number;
  isAlt?: boolean;
};

export type CardRightBadges = {
  ranks?: readonly CardPositionRankBadge[];
  foot?: string;
  weakFoot?: string;
  skillMovesLevel?: string;
  workRateAtt?: string;
  workRateDef?: string;
};

function formatFootShort(raw?: string): string | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes('right')) return 'R';
  if (lower.includes('left')) return 'L';
  if (lower.includes('either') || lower.includes('both')) return 'R/L';
  return undefined;
}

function formatStarDigit(raw?: string): string | undefined {
  if (!raw) return undefined;
  const paren = raw.match(/\((\d)\)/);
  if (paren?.[1]) return paren[1];
  const digit = raw.match(/(\d)/);
  if (digit?.[1]) return digit[1];
  const stars = raw.match(/★/g);
  if (stars && stars.length > 0) return String(stars.length);
  return undefined;
}

function formatWorkRateLetter(raw?: string): string | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower.includes('high')) return 'H';
  if (lower.includes('med')) return 'M';
  if (lower.includes('low')) return 'L';
  return undefined;
}

function formatWorkRateShort(att?: string, def?: string): string | undefined {
  const a = formatWorkRateLetter(att);
  const d = formatWorkRateLetter(def);
  if (a && d) return `${a}/${d}`;
  return a ?? d;
}

export function PlayerCardArt({
  id,
  kinds,
  rating,
  position,
  auctionable,
  displayName,
  playStyles,
  price,
  nameColor = '#FFFFFF',
  ratingColor,
  positionColor,
  className,
  size = 96,
  priority = false,
  animate = false,
  loopSrc,
  rank = 0,
  trainingLevel = 0,
  rightBadges,
}: {
  id: string;
  kinds: string[];
  rating?: number;
  position?: string;
  auctionable?: boolean;
  displayName?: string;
  playStyles?: CardPlayStyle[];
  /** Star Signings buy price drawn on the card, matching RenderZ. */
  price?: number;
  /** RenderZ `animation.colors.name`, derived from the background template. */
  nameColor?: string;
  /** RenderZ `animation.colors.rating`. Defaults from the name color. */
  ratingColor?: string;
  /** RenderZ `animation.colors.position`. Defaults from the name color. */
  positionColor?: string;
  className?: string;
  size?: number;
  priority?: boolean;
  /** Detail-only: play LOOP sprite when a loop kind is present. */
  animate?: boolean;
  /** Same-origin static LOOP sheet URL from the catalog sprite name. */
  loopSrc?: string;
  /** Selected rank (0–6). Draws the bottom-center rank gem when > 0. */
  rank?: number;
  /** Selected training level (0 or 30). Draws the level badge when > 0. */
  trainingLevel?: number;
  /** Detail-only: FCMHub-style right-edge stack (position #rank, foot, SM★WF, WR). */
  rightBadges?: CardRightBadges;
}) {
  const { locale, m } = usePreferences();
  const has = (kind: PlayerImageKind) => kinds.includes(kind);
  const loopKind = animate ? findCardLoopKind(kinds) : undefined;
  const loopFrames = loopKind ? cardLoopMaxFramesFromKind(loopKind) : undefined;
  const showLoop =
    loopKind !== undefined && loopFrames !== undefined && loopFrames > 0;
  const showComposite = has('composite');
  const showStack = showComposite || has('background') || has('card') || showLoop;
  const showBackground = !showComposite && has('background');
  const showLeague = !showComposite && has('league');
  const badges = fm23BadgeLayout(showLeague);
  const badge = Math.round((size * FM23_LAYOUT.nation.width) / FM23_CARD_SIZE);
  const cardName = displayName?.trim();
  const ovr = cardOvrColors(nameColor);
  const ratingFill = ratingColor ?? ovr.rating;
  const positionFill = positionColor ?? ovr.position;
  const overlayStyles = sortPlayStylesByLevelDesc(playStyles ?? []).flatMap(
    (style) => {
      const kind = playStyleImageKind(style.id, style.level);
      return kind ? [{ id: style.id, kind }] : [];
    },
  );

  if (!showStack) {
    return (
      <div
        className={cn('aspect-square w-full shrink-0', className)}
        aria-hidden
      />
    );
  }

  return (
    <div
      className={cn(
        'relative @container aspect-square w-full shrink-0 antialiased [line-height:1.2]',
        price === undefined && !rightBadges
          ? 'overflow-hidden'
          : 'overflow-visible',
        price !== undefined && 'mb-[9%]',
        className,
      )}
    >
      {showComposite ? (
        <PlayerImage
          id={id}
          kind="composite"
          alt={cardName ?? ''}
          width={size}
          height={size}
          hideOnError
          priority={priority}
          className="absolute inset-0 h-full w-full object-contain"
        />
      ) : null}
      {showBackground ? (
        <PlayerImage
          id={id}
          kind="background"
          alt=""
          width={size}
          height={size}
          hideOnError
          priority={priority}
          className="absolute inset-0 h-full w-full"
        />
      ) : null}
      {!showComposite && showLoop && loopKind && loopFrames ? (
        <CardLoopCanvas
          playerId={id}
          kind={loopKind}
          maxFrames={loopFrames}
          src={loopSrc}
        />
      ) : null}
      {!showComposite && has('card') ? (
        <PlayerImage
          id={id}
          kind="card"
          alt=""
          width={size}
          height={size}
          hideOnError
          priority={priority}
          className="absolute inset-0 h-full w-full"
        />
      ) : null}

      {!showComposite && rating !== undefined ? (
        <div
          className="font-card pointer-events-none absolute z-10 flex items-center justify-center leading-none font-bold"
          style={{ ...fm23BoxStyle(FM23_LAYOUT.rating), color: ratingFill }}
        >
          {rating}
        </div>
      ) : null}
      {!showComposite && position ? (
        <div
          className="font-card pointer-events-none absolute z-10 flex items-center justify-center text-center leading-none font-bold uppercase"
          style={{ ...fm23BoxStyle(FM23_LAYOUT.position), color: positionFill }}
        >
          {position}
        </div>
      ) : null}

      {!showComposite && overlayStyles.length > 0 ? (
        <PlayStyleRail playerId={id} styles={overlayStyles} size={size} />
      ) : null}

      {!showComposite && cardName ? <CardName name={cardName} color={nameColor} /> : null}

      {!showComposite && auctionable === false && !rightBadges ? (
        <UntradeableMark playerId={id} size={size} label={m.untradeable} />
      ) : null}

      {rightBadges ? <RightBadgesRail badges={rightBadges} /> : null}

      {!showComposite && has('flag') ? (
        <PlayerImage
          id={id}
          kind="flag"
          alt=""
          width={badge}
          height={badge}
          hideOnError
          className="absolute z-[11]"
          style={fm23BoxStyle(badges.nation)}
        />
      ) : null}
      {showLeague && badges.league ? (
        <PlayerImage
          id={id}
          kind="league"
          alt=""
          width={badge}
          height={badge}
          hideOnError
          className="absolute z-[11]"
          style={fm23BoxStyle(badges.league)}
        />
      ) : null}
      {!showComposite && has('club') ? (
        <PlayerImage
          id={id}
          kind="club"
          alt=""
          width={badge}
          height={badge}
          hideOnError
          className="absolute z-[11]"
          style={fm23BoxStyle(badges.club)}
        />
      ) : null}
      {rank >= 1 && rank <= 6 ? (() => {
        const rankBox = fm23RankLayout(rank);
        return (
          <div
            className="pointer-events-none absolute z-[12] flex items-center justify-center"
            style={{
              left: fm23Pct(rankBox.left),
              top: fm23Pct(rankBox.top),
              width: fm23Pct(rankBox.width),
              height: fm23Pct(rankBox.height),
              transform: 'translate(-50%, -50%)',
            }}
          >
            <RankSpriteIcon
              playerId={id}
              rank={rank}
              size={Math.round((size * rankBox.width) / FM23_CARD_SIZE)}
              className="h-full w-full"
            />
          </div>
        );
      })() : null}
      {trainingLevel > 0 ? (
        <div
          className="font-card pointer-events-none absolute z-[13] flex items-center justify-center leading-none font-bold text-white tabular-nums"
          style={{
            left: fm23Pct(FM23_LAYOUT.trainingLevel.left),
            top: fm23Pct(FM23_LAYOUT.trainingLevel.top),
            fontSize: fm23Cqw(FM23_LAYOUT.trainingLevel.fontSize),
            transform: 'translate(-50%, -50%)',
            textShadow:
              '0 1px 3px rgba(0,0,0,0.95), 0 0 6px rgba(0,0,0,0.8)',
          }}
        >
          {trainingLevel}
        </div>
      ) : null}
      {price !== undefined ? (
        <div
          className="pointer-events-none absolute top-[96%] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-[3px] border border-[#3a3a4d] px-2 py-1 text-white"
          style={{
            background: 'linear-gradient(90deg, #112 0%, #212131 100%)',
            fontSize: fm23Cqw(FM23_LAYOUT.price.fontSize),
          }}
        >
          <PlayerImage
            id={id}
            kind="star-shard"
            alt=""
            width={FM23_LAYOUT.price.icon}
            height={FM23_LAYOUT.price.icon}
            hideOnError
            className="size-[1em] shrink-0"
          />
          <span className="font-card leading-none font-medium tracking-tight tabular-nums">
            {formatCoinAmount(price, locale)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function CardName({ name, color }: { name: string; color: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.offsetParent instanceof HTMLElement ? el.offsetParent : el?.parentElement;
    if (!el || !parent) {
      return;
    }

    const fit = () => {
      el.style.transform = FM23_NAME_TRANSFORM;
      const max = parent.clientWidth * (FM23_LAYOUT.name.maxWidth / FM23_CARD_SIZE);
      const width = el.scrollWidth;
      if (width > max && width > 0) {
        el.style.transform = `${FM23_NAME_TRANSFORM} scale(${max / width}, 1)`;
      }
    };

    fit();
    void document.fonts.ready.then(fit);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [name]);

  return (
    <div
      ref={ref}
      className="font-card pointer-events-none absolute z-10 leading-none font-bold whitespace-nowrap uppercase"
      style={{
        left: fm23Pct(FM23_LAYOUT.name.left),
        top: fm23Pct(FM23_LAYOUT.name.top),
        fontSize: fm23Cqw(FM23_LAYOUT.name.fontSize),
        color,
        transform: FM23_NAME_TRANSFORM,
        transformOrigin: 'center bottom',
      }}
      aria-hidden
    >
      {name}
    </div>
  );
}

function PlayStyleRail({
  playerId,
  styles,
  size,
}: {
  playerId: string;
  styles: Array<{ id: string; kind: PlayerImageKind }>;
  size: number;
}) {
  const iconPx = Math.max(
    8,
    Math.round((size * FM23_LAYOUT.playStyles.icon) / FM23_CARD_SIZE),
  );
  return (
    <div
      className="pointer-events-none absolute z-10 flex flex-col items-center rounded border border-white/15 bg-[#112]/60 backdrop-blur-[2px] [&_img]:size-[12.5cqw]"
      style={{
        top: fm23Pct(FM23_LAYOUT.playStyles.top),
        left: fm23Pct(FM23_LAYOUT.playStyles.left),
        padding: fm23Pct(FM23_LAYOUT.playStyles.padding),
      }}
    >
      {styles.map((style) => (
        <PlayerImage
          key={style.id}
          id={playerId}
          kind={style.kind}
          alt=""
          width={iconPx}
          height={iconPx}
          hideOnError
        />
      ))}
    </div>
  );
}

function RightBadgesRail({ badges }: { badges: CardRightBadges }) {
  const ranks = (badges.ranks ?? []).slice(0, 3);
  const foot = formatFootShort(badges.foot);
  const sm = formatStarDigit(badges.skillMovesLevel);
  const wf = formatStarDigit(badges.weakFoot);
  const wr = formatWorkRateShort(badges.workRateAtt, badges.workRateDef);
  const hasBottom = Boolean(foot || (sm && wf) || wr);

  const pillClass =
    'flex min-w-[14.5cqw] flex-col items-center justify-center rounded-[2.6cqw] border border-white/18 bg-[#0b0e14]/88 px-[2cqw] shadow-[0_4px_12px_rgba(0,0,0,0.55)] backdrop-blur-[3px]';

  return (
    <>
      {ranks.length > 0 ? (
        <div
          className="absolute z-20 flex flex-col items-end gap-[1.5cqw]"
          style={{
            top: fm23Pct(FM23_LAYOUT.playStyles.top),
            right: '3.5%',
          }}
        >
          {ranks.map((item) => {
            const href = item.isAlt
              ? `/best?position=${encodeURIComponent(item.position)}&alt=1`
              : `/best?position=${encodeURIComponent(item.position)}`;
            const isTop3 = item.rank <= 3;
            return (
              <Link
                key={`${item.position}-${item.isAlt ? 'alt' : 'pri'}`}
                href={href}
                title={`#${item.rank} ${item.position}`}
                className={cn(
                  pillClass,
                  'py-[1.5cqw] transition-transform hover:scale-105',
                  item.rank === 1 && 'border-amber-400/65',
                )}
              >
                <span className="text-[3.1cqw] leading-none font-semibold tracking-wider text-white/65 uppercase">
                  {item.position}
                </span>
                <span
                  className={cn(
                    'mt-[0.5cqw] font-mono text-[4.8cqw] leading-none font-bold tabular-nums',
                    isTop3 ? 'text-amber-300' : 'text-white',
                  )}
                >
                  #{item.rank}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}

      {hasBottom ? (
        <div
          className="pointer-events-none absolute z-20 flex flex-col items-end gap-[1.3cqw]"
          style={{
            bottom: '16.5%',
            right: '3.5%',
          }}
        >
          {foot ? (
            <div className={cn(pillClass, 'py-[1.7cqw]')}>
              <span className="text-[4.5cqw] leading-none font-bold text-white">
                {foot}
              </span>
            </div>
          ) : null}

          {sm && wf ? (
            <div className={cn(pillClass, 'flex-row gap-[0.9cqw] py-[1.7cqw]')}>
              <span className="font-mono text-[4.4cqw] leading-none font-bold text-white tabular-nums">
                {sm}
              </span>
              <span className="text-[3.6cqw] leading-none text-amber-400">
                ★
              </span>
              <span className="font-mono text-[4.4cqw] leading-none font-bold text-white tabular-nums">
                {wf}
              </span>
            </div>
          ) : null}

          {wr ? (
            <div className={cn(pillClass, 'py-[1.4cqw]')}>
              <span className="text-[2.6cqw] leading-none font-semibold tracking-wider text-white/55 uppercase">
                WR
              </span>
              <span className="mt-[0.4cqw] font-mono text-[4.1cqw] leading-none font-bold text-white">
                {wr}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function UntradeableMark({
  playerId,
  size,
  label,
}: {
  playerId: string;
  size: number;
  label: string;
}) {
  const iconPx = Math.min(32, Math.round((size * 40) / FM23_CARD_SIZE));
  return (
    <span
      className="pointer-events-none absolute top-0 right-2 z-20 block rounded-full bg-[#112] [@container(min-width:205px)]:right-4"
      style={{ width: 'min(15.625cqw, 32px)', height: 'min(15.625cqw, 32px)' }}
      title={label}
    >
      <PlayerImage
        id={playerId}
        kind="untradeable"
        alt={label}
        width={iconPx}
        height={iconPx}
        className="absolute inset-0 h-full w-full object-contain"
      />
    </span>
  );
}
