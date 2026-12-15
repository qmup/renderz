"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, Heart, Sparkles, Trophy, Users } from "lucide-react";
import { useFollowedPlayerIds } from "@/components/players/followed-players";
import { usePreferences } from "@/components/providers/preferences-provider";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  active: boolean;
  icon: typeof Users;
  count?: number;
};

export function SiteNav({ variant }: { variant: "desktop" | "mobile" }) {
  const pathname = usePathname();
  const { m } = usePreferences();
  const followedIds = useFollowedPlayerIds();

  const isFollowing = pathname.startsWith("/players/following");
  const isPlayers =
    (pathname === "/" || pathname.startsWith("/players")) && !isFollowing;
  const isBest = pathname.startsWith("/best");
  const isDrafts = pathname.startsWith("/drafts");
  const isCodes = pathname.startsWith("/codes");

  const items: NavItem[] = [
    {
      href: "/players",
      label: m.playersTitle,
      active: isPlayers,
      icon: Users,
    },
    {
      href: "/best",
      label: m.bestNav,
      active: isBest,
      icon: Trophy,
    },
    {
      href: "/drafts",
      label: m.draftsNav,
      active: isDrafts,
      icon: Sparkles,
    },
    {
      href: "/codes",
      label: m.codesNav,
      active: isCodes,
      icon: Gift,
    },
    {
      href: "/players/following",
      label: m.followingNav,
      active: isFollowing,
      icon: Heart,
      count: followedIds.length,
    },
  ];

  if (variant === "desktop") {
    return (
      <nav
        aria-label="Primary"
        className="hidden items-center gap-1 sm:flex"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                item.active
                  ? "bg-muted text-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon
                aria-hidden
                className={cn(
                  "size-3.5 shrink-0",
                  item.href === "/best" && item.active && "text-amber-500",
                  item.href === "/codes" && item.active && "text-emerald-500",
                  item.href === "/players/following" &&
                    (item.count ?? 0) > 0 &&
                    "text-rose-500",
                )}
              />
              <span>{item.label}</span>
              {item.count !== undefined && item.count > 0 ? (
                <span className="bg-background text-muted-foreground rounded-full border px-1.5 text-[11px] leading-4 tabular-nums">
                  {item.count}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Primary"
      className="border-border/70 grid grid-cols-5 border-t sm:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            className={cn(
              "relative flex h-10 items-center justify-center gap-1 px-0.5 text-[11px] font-medium whitespace-nowrap transition-colors",
              item.active
                ? "text-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-3.5 shrink-0",
                item.href === "/best" && item.active && "text-amber-500",
                item.href === "/codes" && item.active && "text-emerald-500",
                item.href === "/players/following" &&
                  (item.count ?? 0) > 0 &&
                  "text-rose-500",
              )}
            />
            <span className="truncate">{item.label}</span>
            {item.count !== undefined && item.count > 0 ? (
              <span className="bg-muted text-muted-foreground rounded-full px-1 text-[10px] leading-4 tabular-nums">
                {item.count}
              </span>
            ) : null}
            {item.active ? (
              <span
                aria-hidden
                className="bg-primary absolute inset-x-3 bottom-0 h-0.5 rounded-full"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
