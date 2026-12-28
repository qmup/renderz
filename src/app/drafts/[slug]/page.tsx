import { redirect } from "next/navigation";

export default async function DraftSlugRedirectPage({
  params,
}: PageProps<"/drafts/[slug]">) {
  const { slug } = await params;
  redirect(`/drafts#${encodeURIComponent(slug)}`);
}
