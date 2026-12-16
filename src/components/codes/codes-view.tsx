"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button } from "@/components/ui/button";
import type { RedeemCodeItem, RedeemCodesSnapshot } from "@/lib/codes/sync";

export function CodesView({
  initialSnapshot,
}: {
  initialSnapshot: RedeemCodesSnapshot;
}) {
  const { m } = usePreferences();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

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

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-3 py-6 sm:px-4 sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {m.codesTitle}
        </h1>
      </header>

      {/* Active Codes */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-semibold tracking-tight sm:text-lg">
          {m.codesActiveHeading}
        </h2>

        {initialSnapshot.active.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {initialSnapshot.active.map((item) => (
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

        {initialSnapshot.expired.length > 0 ? (
          <ul className="divide-border/70 divide-y rounded-xl border">
            {initialSnapshot.expired.map((item) => (
              <li
                key={item.code}
                className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <code className="text-muted-foreground font-mono text-sm font-semibold tracking-wide line-through">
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
