"use client";

import { useMemo, useState } from "react";
import { BarChart3, Target } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  POOL_A_HEADLINE_PCT,
  POOL_B_BASE_PCT,
  POOL_C_HEADLINE_PCT,
  computeDrawsToHitAnalytics,
  type DraftConfig,
  type DraftPoolId,
} from "@/lib/draft/engine";
import { cn } from "@/lib/utils";

function formatPct(value: number, locale: string): string {
  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function formatDecimal(value: number, locale: string): string {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 1,
    minimumFractionDigits: value % 1 === 0 ? 0 : 1,
  }).format(value);
}

const CHART_W = 300;
const CHART_H = 128;
const PLOT_TOP = 10;
const PLOT_BOTTOM = 116;
const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;

const POOL_CHART_COLORS: Record<
  DraftPoolId,
  { stroke: string; fillId: string; stopColor: string }
> = {
  A: { stroke: "#10b981", fillId: "draft-grad-a", stopColor: "#10b981" },
  B: { stroke: "#8b5cf6", fillId: "draft-grad-b", stopColor: "#8b5cf6" },
  C: { stroke: "#38bdf8", fillId: "draft-grad-c", stopColor: "#38bdf8" },
};

export function DraftOddsSidebar({
  config,
  poolCounts,
  totalDraws,
}: {
  config: DraftConfig;
  poolCounts: Record<DraftPoolId, number>;
  totalDraws: number;
}) {
  const { locale, m } = usePreferences();
  const [chartPool, setChartPool] = useState<DraftPoolId>("A");
  const analytics = useMemo(
    () => computeDrawsToHitAnalytics(chartPool),
    [chartPool],
  );

  const poolBOvrMin = Math.min(...config.poolB.map((t) => t.ovr));
  const poolBOvrMax = Math.max(...config.poolB.map((t) => t.ovr));
  const poolCOvrMin = Math.min(...config.poolC.map((t) => t.ovr));
  const poolCOvrMax = Math.max(...config.poolC.map((t) => t.ovr));

  const { linePath, areaPath, medianX } = useMemo(() => {
    const pts = analytics.points;
    const denom = Math.max(1, pts.length - 1);
    const coords = pts.map((pt, idx) => {
      const x = (idx / denom) * CHART_W;
      const y = PLOT_BOTTOM - pt.cdf * PLOT_HEIGHT;
      return { x, y, draw: pt.draw };
    });
    const line = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");
    const area = `${line} L${CHART_W},${PLOT_BOTTOM} L0,${PLOT_BOTTOM} Z`;
    const medIdx = Math.max(0, Math.min(pts.length - 1, analytics.median - 1));
    return {
      linePath: line,
      areaPath: area,
      medianX: (medIdx / denom) * CHART_W,
    };
  }, [analytics]);

  const colors = POOL_CHART_COLORS[chartPool];

  return (
    <aside className="flex flex-col gap-4">
      {/* Card 1: Odds & Guarantees */}
      <section className="bg-card rounded-2xl border p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg border">
            <BarChart3 className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-sm font-semibold tracking-wide uppercase">
              {m.draftOddsTitle}
            </h2>
            <p className="text-muted-foreground text-xs">{m.draftOddsSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* Pool A */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                  {m.draftPoolLabel("A")}
                </span>
                <span className="text-muted-foreground">
                  {m.draftCardsCount(config.poolA.length)}
                </span>
              </div>
              <span className="font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                {formatPct(POOL_A_HEADLINE_PCT, locale)}
              </span>
            </div>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-amber-500"
                style={{ width: `${Math.max(3, POOL_A_HEADLINE_PCT)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground">{m.draftPoolAGuaranteeRule}</span>
              {totalDraws > 0 ? (
                <span className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                  {m.draftYouGot(poolCounts.A)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Pool B */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-violet-700 uppercase dark:text-violet-300">
                  {m.draftPoolLabel("B")}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  OVR {poolBOvrMin}–{poolBOvrMax}
                </span>
              </div>
              <span className="font-semibold text-violet-600 tabular-nums dark:text-violet-400">
                {formatPct(POOL_B_BASE_PCT, locale)}
              </span>
            </div>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: `${POOL_B_BASE_PCT}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground">{m.draftPoolBGuaranteeRule}</span>
              {totalDraws > 0 ? (
                <span className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                  {m.draftYouGot(poolCounts.B)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Pool C */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-sky-700 uppercase dark:text-sky-300">
                  {m.draftPoolLabel("C")}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  OVR {poolCOvrMin}–{poolCOvrMax}
                </span>
              </div>
              <span className="font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                {formatPct(POOL_C_HEADLINE_PCT, locale)}
              </span>
            </div>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-sky-500"
                style={{ width: `${POOL_C_HEADLINE_PCT}%` }}
              />
            </div>
            {totalDraws > 0 ? (
              <div className="flex justify-end text-[11px]">
                <span className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                  {m.draftYouGot(poolCounts.C)}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Card 2: Draws-to-Hit Analytics & CDF Curve */}
      <section className="bg-card rounded-2xl border p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg border">
            <Target className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-sm font-semibold tracking-wide uppercase">
              {m.draftDrawsToHitTitle(chartPool)}
            </h2>
            <p className="text-muted-foreground text-xs">
              {m.draftDrawsToHitSubtitle}
            </p>
          </div>
        </div>

        <div
          className="bg-muted/70 mb-4 grid grid-cols-3 gap-1 rounded-lg p-1"
          role="tablist"
          aria-label={m.draftDrawsToHitTitle(chartPool)}
        >
          {(["A", "B", "C"] as const).map((pool) => (
            <button
              key={pool}
              type="button"
              role="tab"
              aria-selected={chartPool === pool}
              onClick={() => setChartPool(pool)}
              className={cn(
                "cursor-pointer rounded-md py-1.5 text-xs font-medium transition",
                chartPool === pool
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.draftPoolLabel(pool)}
            </button>
          ))}
        </div>

        <dl className="mb-4 flex flex-col gap-2 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{m.draftStatMean}</dt>
            <dd className="font-heading text-base font-bold tabular-nums">
              {formatDecimal(analytics.mean, locale)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{m.draftStatMedian}</dt>
            <dd className="font-heading text-base font-bold tabular-nums">
              {analytics.median}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">{m.draftStatP90}</dt>
            <dd className="font-heading text-base font-bold text-amber-600 tabular-nums dark:text-amber-400">
              {analytics.p90}
            </dd>
          </div>
        </dl>

        <div className="w-full">
          <svg
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            className="h-28 w-full overflow-visible"
            role="img"
            aria-label={m.draftDrawsToHitTitle(chartPool)}
          >
            <defs>
              <linearGradient id={colors.fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.stopColor} stopOpacity="0.35" />
                <stop offset="100%" stopColor={colors.stopColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <line
              x1="0"
              y1={PLOT_BOTTOM}
              x2={CHART_W}
              y2={PLOT_BOTTOM}
              stroke="currentColor"
              strokeOpacity="0.15"
            />
            <line
              x1={medianX}
              y1={PLOT_TOP}
              x2={medianX}
              y2={PLOT_BOTTOM}
              stroke="#f59e0b"
              strokeOpacity="0.65"
              strokeDasharray="3 3"
            />
            <path d={areaPath} fill={`url(#${colors.fillId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={colors.stroke}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <div className="text-muted-foreground mt-1 flex items-center justify-between text-[11px] tabular-nums">
            <span>{m.draftAxisDrawOne}</span>
            <span className="font-medium text-amber-600 dark:text-amber-400">
              50% · {analytics.median}
            </span>
            <span>90% · {analytics.p90}</span>
            <span>{analytics.maxDraw}</span>
          </div>
          {analytics.guaranteedAt ? (
            <p className="text-muted-foreground mt-1.5 text-[11px]">
              {analytics.pool === "A"
                ? m.draftPoolAGuaranteeRule
                : m.draftPoolBGuaranteeRule}
            </p>
          ) : null}
        </div>
      </section>
    </aside>
  );
}
