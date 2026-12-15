import Link from "next/link";
import { headers } from "next/headers";
import { CatalogUpdateControl } from "@/components/catalog-update-control";
import { HeaderControls } from "@/components/header-controls";
import { SiteNav } from "@/components/site-nav";
import { messages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import {
  hostnameFromHostHeader,
  isLocalhostHostname,
} from "@/lib/http/localhost";

export async function SiteHeader() {
  const host = (await headers()).get("host") ?? "";
  const showCatalogUpdate = isLocalhostHostname(hostnameFromHostHeader(host));
  const copy = messages[await getLocale()];

  return (
    <header className="border-border bg-background/95 sticky top-0 z-30 border-b backdrop-blur-sm">
      <div className="mx-auto flex h-11 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:h-14 sm:gap-4 sm:px-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Link href="/players" className="flex min-w-0 items-center gap-2">
            <span
              className="bg-primary h-4 w-1 shrink-0 rounded-full sm:h-5"
              aria-hidden
            />
            <span className="font-heading truncate text-sm font-semibold tracking-tight">
              {copy.brand}
            </span>
          </Link>
          <SiteNav variant="desktop" />
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <HeaderControls />
          {showCatalogUpdate ? <CatalogUpdateControl /> : null}
        </div>
      </div>
      <SiteNav variant="mobile" />
    </header>
  );
}
