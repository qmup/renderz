import { getPostgresDb } from "@/db/postgres";
import {
  ensureVnProtectionAndAuditSchema,
  isVnLockTriggerActive,
} from "@/db/vn-lock-guard";
import { listVnAuditLogs } from "@/lib/admin/audit-log";
import { requireAdmin } from "@/lib/admin/auth";
import { listProgramOvrRules } from "@/lib/admin/program-ovr-rules";
import { programEventLabel } from "@/lib/catalog/programs";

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
    const [logs, dbLockTriggerActive, rules] = await Promise.all([
      listVnAuditLogs(db, limit),
      isVnLockTriggerActive(db),
      listProgramOvrRules(db),
    ]);

    return Response.json({
      ok: true,
      dbLockTriggerActive,
      activeRules: rules.map((rule) => ({
        programId: rule.programId,
        label: programEventLabel(rule.programId),
        ovrOffset: rule.ovrOffset,
        updatedAt: rule.updatedAt,
      })),
      logs,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Lỗi máy chủ." },
      { status: 500 },
    );
  }
}
