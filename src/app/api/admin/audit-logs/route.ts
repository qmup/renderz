import { getPostgresDb } from "@/db/postgres";
import {
  ensureVnProtectionAndAuditSchema,
  isVnLockTriggerActive,
} from "@/db/vn-lock-guard";
import { listVnAuditLogs } from "@/lib/admin/audit-log";
import { requireAdmin } from "@/lib/admin/auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) {
    return auth.response;
  }
  try {
    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get("limit") ?? "100");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 100;

    const db = getPostgresDb();
    await ensureVnProtectionAndAuditSchema(db);
    const [logs, dbLockTriggerActive] = await Promise.all([
      listVnAuditLogs(db, limit),
      isVnLockTriggerActive(db),
    ]);

    return Response.json({
      ok: true,
      dbLockTriggerActive,
      logs,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Lỗi máy chủ." },
      { status: 500 },
    );
  }
}
