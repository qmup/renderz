import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftWorkspace } from "@/components/draft/draft-workspace";
import { loadDraftConfig, loadHydratedDraft } from "@/lib/draft/catalog";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/drafts/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const config = await loadDraftConfig(slug);
  const copy = messages[locale];
  if (!config) {
    return { title: copy.draftsTitle };
  }
  return {
    title: locale === "vi" ? config.titleVi : config.titleEn,
    description: copy.draftsSubtitle,
  };
}

export default async function DraftDetailPage({
  params,
}: PageProps<"/drafts/[slug]">) {
  const { slug } = await params;
  const draft = await loadHydratedDraft(slug);
  if (!draft) {
    notFound();
  }
  return <DraftWorkspace draft={draft} />;
}
