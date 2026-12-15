"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Info,
  RefreshCw,
} from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GARENA_VN_REDEEM_URL } from "@/lib/codes/fcmhub-parser";
import type {
  RedeemCodeItem,
  RedeemCodesSnapshot,
  SyncRedeemCodesResult,
} from "@/lib/codes/sync";
import { dateLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

function formatDateLong(ms: number, locale: "en" | "vi"): string {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "long",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(ms);
}

function formatDateTimeShort(ms: number, locale: "en" | "vi"): string {
  return new Intl.DateTimeFormat(dateLocale(locale), {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(ms);
}

export function CodesView({
  initialSnapshot,
}: {
  initialSnapshot: RedeemCodesSnapshot;
}) {
  const { locale, m } = usePreferences();
  const [snapshot, setSnapshot] = useState<RedeemCodesSnapshot>(initialSnapshot);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "success" | "warning";
    text: string;
  } | null>(null);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleRefresh = async () => {
    if (syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/codes", { method: "POST" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as RedeemCodesSnapshot & {
        sync?: SyncRedeemCodesResult;
      };
      setSnapshot({
        active: data.active ?? [],
        expired: data.expired ?? [],
        lastSyncedAt: data.lastSyncedAt,
        sourceUpdatedAt: data.sourceUpdatedAt,
        lastError: data.lastError,
      });

      const sync = data.sync;
      if (sync?.error) {
        setFeedback({ tone: "warning", text: m.codesSyncError });
      } else if (sync?.skippedReason === "cooldown") {
        setFeedback({ tone: "info", text: m.codesSyncCooldown });
      } else if (sync && sync.added > 0) {
        setFeedback({
          tone: "success",
          text: m.codesSyncAddedToast(sync.added),
        });
      } else {
        setFeedback({ tone: "info", text: m.codesSyncUpToDate });
      }
    } catch {
      setFeedback({ tone: "warning", text: m.codesSyncError });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-3 py-6 sm:gap-8 sm:px-4 sm:py-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.18em] uppercase">
            {m.codesEyebrow}
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            {m.codesTitle}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
            {m.codesSubtitle}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className={cn(
                "tabular-nums",
                snapshot.active.length > 0 &&
                  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
              )}
            >
              {m.codesActiveCount(snapshot.active.length)}
            </Badge>
            <Badge variant="outline" className="text-muted-foreground tabular-nums">
              {m.codesExpiredCount(snapshot.expired.length)}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={syncing}
            className="gap-1.5"
          >
            <RefreshCw
              aria-hidden
              className={cn("size-3.5", syncing && "animate-spin")}
            />
            <span>{syncing ? m.codesRefreshing : m.codesRefresh}</span>
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <a
              href={GARENA_VN_REDEEM_URL}
              target="_blank"
              rel="noreferrer noopener"
            >
              <span>{m.codesOpenPortal}</span>
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          </Button>
        </div>
      </header>

      {feedback ? (
        <div
          role="status"
          className={cn(
            "rounded-xl border px-3.5 py-2.5 text-sm",
            feedback.tone === "success" &&
              "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
            feedback.tone === "warning" &&
              "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
            feedback.tone === "info" &&
              "border-border bg-muted/50 text-muted-foreground",
          )}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Active Codes */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold tracking-tight sm:text-xl">
            {m.codesActiveHeading}
          </h2>
          {snapshot.sourceUpdatedAt ? (
            <time
              dateTime={new Date(snapshot.sourceUpdatedAt).toISOString()}
              suppressHydrationWarning
              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs"
            >
              <Clock aria-hidden className="size-3.5" />
              <span>
                {m.codesUpdatedAt(
                  formatDateLong(snapshot.sourceUpdatedAt, locale),
                )}
              </span>
            </time>
          ) : null}
        </div>

        {snapshot.active.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {snapshot.active.map((item) => (
              <ActiveCodeCard
                key={item.code}
                item={item}
                copied={copiedCode === item.code}
                onCopy={handleCopy}
                locale={locale}
              />
            ))}
          </div>
        ) : (
          <div className="bg-card/60 flex items-center gap-3 rounded-xl border border-dashed px-4 py-6">
            <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
              <Gift aria-hidden className="size-5" />
            </div>
            <p className="text-muted-foreground text-sm">{m.codesEmptyActive}</p>
          </div>
        )}

        {/* Redeem instructions */}
        <div className="bg-muted/40 flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm">
          <Info
            aria-hidden
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <div className="flex flex-col gap-0.5">
            <span className="font-medium">{m.codesRedeemHelpTitle}</span>
            <p className="text-muted-foreground text-xs leading-relaxed sm:text-sm">
              {m.codesRedeemHelpBody}
            </p>
          </div>
        </div>
      </section>

      {/* Expired Codes */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-semibold tracking-tight sm:text-xl">
          {m.codesExpiredHeading}
        </h2>

        {snapshot.expired.length > 0 ? (
          <ul className="bg-card/40 divide-border/70 divide-y rounded-xl border">
            {snapshot.expired.map((item) => {
              const isCopied = copiedCode === item.code;
              return (
                <li
                  key={item.code}
                  className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="text-muted-foreground font-mono text-sm font-semibold tracking-wide line-through decoration-muted-foreground/50">
                        {item.code}
                      </code>
                      <Badge
                        variant="outline"
                        className="text-muted-foreground h-5 px-1.5 text-[10px] font-medium uppercase"
                      >
                        {m.codesExpiredBadge}
                      </Badge>
                    </div>
                    {item.reward ? (
                      <span className="text-muted-foreground text-sm">
                        {item.reward}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.sourceUpdatedAt ? (
                      <time
                        dateTime={new Date(item.sourceUpdatedAt).toISOString()}
                        suppressHydrationWarning
                        className="text-muted-foreground/80 text-xs tabular-nums"
                      >
                        {formatDateLong(item.sourceUpdatedAt, locale)}
                      </time>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy(item.code)}
                      className="text-muted-foreground h-7 gap-1 px-2 text-xs"
                      aria-label={`${m.codesCopy} ${item.code}`}
                    >
                      {isCopied ? (
                        <Check aria-hidden className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy aria-hidden className="size-3.5" />
                      )}
                      <span>{isCopied ? m.codesCopied : m.codesCopy}</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">{m.codesEmptyExpired}</p>
        )}
      </section>

      {/* Sync status footnote */}
      {snapshot.lastSyncedAt ? (
        <p className="text-muted-foreground/80 text-xs" suppressHydrationWarning>
          {m.codesSyncedAt(formatDateTimeShort(snapshot.lastSyncedAt, locale))}
        </p>
      ) : null}
    </main>
  );
}

function ActiveCodeCard({
  item,
  copied,
  onCopy,
  locale,
}: {
  item: RedeemCodeItem;
  copied: boolean;
  onCopy: (code: string) => void;
  locale: "en" | "vi";
}) {
  const { m } = usePreferences();
  const redeemHref = item.link || GARENA_VN_REDEEM_URL;

  return (
    <article className="bg-card flex flex-col justify-between gap-3 rounded-xl border p-4 shadow-xs">
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <code className="font-mono text-lg font-bold tracking-wider break-all">
            {item.code}
          </code>
          <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300">
            {m.codesActiveBadge}
          </Badge>
        </div>
        {item.reward ? (
          <p className="text-foreground/90 text-sm leading-relaxed">
            {item.reward}
          </p>
        ) : null}
        {item.endsAt ? (
          <p
            className="text-muted-foreground text-xs"
            suppressHydrationWarning
          >
            {m.codesExpiresAt(formatDateTimeShort(item.endsAt, locale))}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant={copied ? "secondary" : "default"}
          onClick={() => onCopy(item.code)}
          className="gap-1.5"
        >
          {copied ? (
            <Check aria-hidden className="size-3.5 text-emerald-500" />
          ) : (
            <Copy aria-hidden className="size-3.5" />
          )}
          <span>{copied ? m.codesCopied : m.codesCopy}</span>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-1.5">
          <a href={redeemHref} target="_blank" rel="noreferrer noopener">
            <span>{m.codesOpenPortal}</span>
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </Button>
      </div>
    </article>
  );
}
