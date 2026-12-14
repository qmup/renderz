import { redirect } from "next/navigation";
import { DEFAULT_DRAFT_SLUG } from "@/lib/draft/catalog";

export default function DraftsIndexPage() {
  redirect(`/drafts/${DEFAULT_DRAFT_SLUG}`);
}
