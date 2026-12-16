import type { Metadata } from "next";
import { CodesView } from "@/components/codes/codes-view";
import { readRedeemCodesSnapshot } from "@/lib/codes/sync";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function generateMetadata(): Promise<Metadata> {
  const copy = messages[await getLocale()];
  return {
    title: copy.codesTitle,
    description: copy.codesSubtitle,
  };
}

export default async function CodesPage() {
  const snapshot = await readRedeemCodesSnapshot();
  return <CodesView initialSnapshot={snapshot} />;
}
