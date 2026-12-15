import type { Metadata } from "next";
import {
  BestRankingsView,
  type BestUrlState,
} from "@/components/best/best-rankings-view";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { queryBestPlayersByPosition } from "@/lib/ranking/catalog-rankings";
import { normalizeRankedPosition } from "@/lib/ranking/position-ranker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function optionalInt(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isInteger(n) ? n : undefined;
}

export async function generateMetadata(): Promise<Metadata> {
  const copy = messages[await getLocale()];
  return {
    title: copy.bestTitle,
    description: copy.bestSubtitle,
  };
}

export default async function BestPlayersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const position = normalizeRankedPosition(firstParam(params.position));
  const alt = firstParam(params.alt) === "1" || firstParam(params.alt) === "true";
  const minOvr = optionalInt(firstParam(params.minOvr));
  const maxOvr = optionalInt(firstParam(params.maxOvr));
  const styleLevel = optionalInt(firstParam(params.styleLevel));
  const auctionable = firstParam(params.auctionable) === "1";
  const shop = firstParam(params.shop) === "1";
  const q = (firstParam(params.q) ?? "").trim();
  const page = Math.max(1, optionalInt(firstParam(params.page)) ?? 1);

  const result = await queryBestPlayersByPosition({
    position,
    includeAlt: alt,
    minOvr,
    maxOvr,
    minPlayStyleLevel: styleLevel,
    auctionableOnly: auctionable,
    inShopOnly: shop,
    search: q || undefined,
    page,
    pageSize: 24,
  });

  const urlState: BestUrlState = {
    position,
    alt,
    minOvr,
    maxOvr,
    styleLevel,
    auctionable: auctionable || undefined,
    shop: shop || undefined,
    q,
    page: result.page,
  };

  return <BestRankingsView result={result} state={urlState} />;
}
