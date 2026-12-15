"use client";

import { useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import type {
  RedeemCodeItem,
  RedeemCodesSnapshot,
  SyncRedeemCodesResult,
} from "@/lib/codes/sync";
import { cn } from "@/lib/utils";

export function CodesView({
  initialSnapshot,
}: {
  initialSnapshot: RedeemCodesSnapshot;
}) {
  const { m } = usePreferences();
  const [snapshot, setSnapshot] = useState<RedeemCodesSnapshot>(initialSnapshot);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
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
        setFeedback(m.codesSyncError);
      } else if (sync?.skippedReason === "cooldown") {
        setFeedback(m.codesSyncCooldown);
      } else if (sync && sync.added > 0) {
        setFeedback(m.codesSyncAddedToast(sync.added));
      } else {
        setFeedback(m.codesSyncUpToDate);
      }
    } catch {
      setFeedback(m.codesSyncError);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-3 py-6 sm:px-4 sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {m.codesTitle}
        </h1>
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
      </header>

      {feedback ? (
        <p role="status" className="text-muted-foreground -mt-3 text-xs">
          {feedback}
        </p>
      ) : null}

      {/* Active Codes */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-semibold tracking-tight sm:text-lg">
          {m.codesActiveHeading}
        </h2>

        {snapshot.active.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {snapshot.active.map((item) => (
              <ActiveCodeCard
                key={item.code}
                item={item}
                copied={copiedCode === item.code}
                onCopy={handleCopy}
              />
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{m.codesEmptyActive}</p>
        )}
      </section>

      {/* Expired Codes */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-semibold tracking-tight sm:text-lg">
          {m.codesExpiredHeading}
        </h2>

        {snapshot.expired.length > 0 ? (
          <ul className="divide-border/70 divide-y rounded-xl border">
            {snapshot.expired.map((item) => (
              <li
                key={item.code}
                className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <code className="text-muted-foreground font-mono text-sm font-semibold tracking-wide">
                  {item.code}
                </code>
                {item.reward ? (
                  <span className="text-muted-foreground text-sm">
                    {item.reward}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">{m.codesEmptyExpired}</p>
        )}
      </section>
    </main>
  );
}

function ActiveCodeCard({
  item,
  copied,
  onCopy,
}: {
  item: RedeemCodeItem;
  copied: boolean;
  onCopy: (code: string) => void;
}) {
  const { m } = usePreferences();

  return (
    <article className="bg-card flex items-center justify-between gap-3 rounded-xl border px-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <code className="font-mono text-base font-bold tracking-wider break-all">
          {item.code}
        </code>
        {item.reward ? (
          <p className="text-muted-foreground text-sm">{item.reward}</p>
        ) : null}
      </div>

      <Button
        type="button"
        size="sm"
        variant={copied ? "secondary" : "outline"}
        onClick={() => onCopy(item.code)}
        className="shrink-0 gap-1.5"
      >
        {copied ? (
          <Check aria-hidden className="size-3.5 text-emerald-500" />
        ) : (
          <Copy aria-hidden className="size-3.5" />
        )}
        <span>{copied ? m.codesCopied : m.codesCopy}</span>
      </Button>
    </article>
  );
}
