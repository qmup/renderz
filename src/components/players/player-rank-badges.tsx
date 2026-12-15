import Link from "next/link";
import { Trophy } from "lucide-react";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { getPlayerPositionBadges } from "@/lib/ranking/catalog-rankings";
import { cn } from "@/lib/utils";

export async function PlayerRankBadges({ playerId }: { playerId: string }) {
  const [badges, locale] = await Promise.all([
    getPlayerPositionBadges(playerId),
    getLocale(),
  ]);
  if (badges.length === 0) {
    return null;
  }
  const copy = messages[locale];

  return (
    <div className="flex flex-col items-center gap-1.5 sm:items-start">
      <span className="text-muted-foreground text-[10px] tracking-[0.14em] uppercase">
        {copy.bestPositionRankTitle}
      </span>
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
        {badges.map((badge) => {
          const href = badge.isAlt
            ? `/best?position=${badge.position}&alt=1`
            : `/best?position=${badge.position}`;
          const isTop3 = badge.rank <= 3;
          const isTop10 = badge.rank <= 10;
          return (
            <Link
              key={`${badge.position}-${badge.isAlt ? "alt" : "pri"}`}
              href={href}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors hover:opacity-85",
                badge.rank === 1
                  ? "border-amber-400/70 bg-amber-400/15 text-amber-600 dark:text-amber-300"
                  : isTop3
                    ? "border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : isTop10
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "bg-card text-foreground border-border",
              )}
            >
              {isTop3 && <Trophy className="size-3.5 shrink-0" />}
              <span className="font-mono font-bold tabular-nums">
                #{badge.rank}
              </span>
              <span>{badge.position}</span>
              {badge.isAlt && (
                <span className="text-muted-foreground text-[10px] font-medium">
                  ({copy.bestAltShort})
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
