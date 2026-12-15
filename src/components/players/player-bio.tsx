import { MarketRefresh } from '@/components/players/market-refresh';
import {
  displayFootLabel,
  displayWorkRateLabel,
  formatStarRating,
} from '@/lib/display';
import type { Player } from '@/lib/domain/player';
import type { Locale } from '@/lib/i18n/locale';
import { messages, type Messages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

type BioItem = {
  label: string;
  value?: string;
};

function itemsFromPlayer(
  player: Player,
  copy: Messages,
  locale: Locale,
): BioItem[] {
  return [
    { label: copy.birthday, value: player.birthday },
    {
      label: copy.heightWeight,
      value:
        player.heightCm && player.weightKg
          ? `${player.heightCm} cm / ${player.weightKg} kg`
          : player.heightCm
            ? `${player.heightCm} cm`
            : player.weightKg
              ? `${player.weightKg} kg`
              : undefined,
    },
    {
      label: copy.feet,
      value: (() => {
        const foot = displayFootLabel(player.foot, locale);
        const weak = formatStarRating(player.weakFoot);
        if (foot && weak) {
          return `${foot} / ${weak}`;
        }
        return foot ?? weak;
      })(),
    },
    {
      label: copy.skillMoves,
      value: formatStarRating(player.skillMovesLevel),
    },
    {
      label: copy.workRates,
      value:
        player.workRateAtt || player.workRateDef
          ? `${displayWorkRateLabel(player.workRateAtt, locale) ?? '—'} / ${displayWorkRateLabel(player.workRateDef, locale) ?? '—'}`
          : undefined,
    },
  ];
}

export async function PlayerBio({ player }: { player: Player }) {
  const locale = await getLocale();
  const copy = messages[locale];
  const items = itemsFromPlayer(player, copy, locale);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-lg font-medium">{copy.bio}</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="bg-card rounded-xl border px-3 py-2.5"
          >
            <dt className="text-muted-foreground text-[10px] tracking-[0.14em] uppercase">
              {item.label}
            </dt>
            <dd className="mt-1 text-sm font-medium">{item.value ?? '—'}</dd>
          </div>
        ))}
        {player.auctionable === true ? (
          <MarketRefresh playerId={player.id} />
        ) : null}
      </dl>
    </section>
  );
}
