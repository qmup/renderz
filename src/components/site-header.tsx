import { headers } from "next/headers";
import { CatalogUpdateControl } from "@/components/catalog-update-control";
import { SiteHeaderClient } from "@/components/site-header-client";
import {
  hostnameFromHostHeader,
  isLocalhostHostname,
} from "@/lib/http/localhost";

export async function SiteHeader() {
  const host = (await headers()).get("host") ?? "";
  const showCatalogUpdate = isLocalhostHostname(hostnameFromHostHeader(host));

  return (
    <SiteHeaderClient
      catalogUpdateSlot={showCatalogUpdate ? <CatalogUpdateControl /> : null}
    />
  );
}
