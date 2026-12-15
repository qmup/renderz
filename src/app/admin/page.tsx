import type { Metadata } from "next";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
import { isAdminAuthenticated, isAdminConfigured } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "VN Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const configured = isAdminConfigured();
  const authenticated = configured && (await isAdminAuthenticated());
  return (
    <AdminWorkspace
      initialConfigured={configured}
      initialAuthenticated={authenticated}
    />
  );
}
