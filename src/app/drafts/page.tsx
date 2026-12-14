import type { Metadata } from "next";
import { DraftIndexGrid } from "@/components/draft/draft-index-grid";
import { loadHydratedDraftIndex } from "@/lib/draft/catalog";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = messages[await getLocale()];
  return {
    title: copy.draftIndexTitle,
    description: copy.draftIndexSubtitle,
  };
}

export default async function DraftsIndexPage() {
  const { drafts, nowMs } = await loadHydratedDraftIndex();
  return <DraftIndexGrid drafts={drafts} nowMs={nowMs} />;
}
