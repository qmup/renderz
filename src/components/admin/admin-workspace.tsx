"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Layers,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import type { VnAuditLogRecord } from "@/lib/admin/audit-log";
import type {
  AdminPlayStyleOption,
  AdminProgramOption,
  AdminTraitOption,
} from "@/app/api/admin/options/route";
import { PlayStyleTraitPicker } from "@/components/admin/playstyle-trait-picker";
import { PlayerCardArt } from "@/components/players/player-card-art";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import type {
  AvailableImageKind,
  Player,
  PlayerTrait,
  PlayStyle,
} from "@/lib/domain/player";
import {
  GK_STAT_GROUP_NAME_VI,
  STAT_GROUP_NAME_VI,
} from "@/lib/i18n/fcm-vi";
import { DETAIL_STAT_GROUPS, GK_DETAIL_STAT_GROUPS, statLabel } from "@/lib/stats";
import { cn } from "@/lib/utils";

type AdminSearchItem = {
  id: string;
  slug: string;
  name: string;
  cardName: string | null;
  rating: number;
  vnBaseRating: number | null;
  vnLockedAt: number | null;
  archivedAt: number | null;
  position: string | null;
  programId: string | null;
  eventProgramId: string | null;
  programName: string | null;
  auctionable: boolean | null;
  playStyles: PlayStyle[];
  traits: PlayerTrait[];
  availableImageKinds: AvailableImageKind[];
  nameColor: string | null;
  ratingColor: string | null;
  positionColor: string | null;
};

type AdminPlayerDetail = {
  player: Player;
  vnMeta: {
    vnBaseRating: number | null;
    vnLockedAt: number | null;
    archivedAt: number | null;
    eventProgramId: string | null;
  };
  siblings: Array<{
    id: string;
    name: string;
    rating: number;
    position: string | null;
    auctionable: boolean | null;
    vnLockedAt: number | null;
    archivedAt: number | null;
  }>;
};

type TabKey = "edit" | "program" | "custom" | "history";

const AUDIT_ACTION_LABELS: Record<VnAuditLogRecord["action"], string> = {
  program_offset: "Chỉnh OVR sự kiện",
  program_restore: "Reset OVR sự kiện",
  player_patch: "Sửa cầu thủ",
  player_unlock: "Mở khóa cầu thủ",
  custom_player: "Thẻ độc quyền VN",
  cli_override: "CLI vn:apply",
  sync_auto_offset: "Tự động khi sync",
};

function formatAuditTime(ms: number): string {
  return new Date(ms).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour12: false,
  });
}

type Notice = {
  kind: "success" | "error";
  text: string;
};

function statsArrayToMap(stats: Player["stats"]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const stat of stats) {
    out[stat.key] = String(stat.value);
  }
  return out;
}

export function AdminWorkspace({
  initialConfigured,
  initialAuthenticated,
}: {
  initialConfigured: boolean;
  initialAuthenticated: boolean;
}) {
  const [configured] = useState(initialConfigured);
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<TabKey>("edit");
  const [notice, setNotice] = useState<Notice | null>(null);

  // Catalog options (playStyles, traits, programs)
  const [playStyleOptions, setPlayStyleOptions] = useState<AdminPlayStyleOption[]>([]);
  const [traitOptions, setTraitOptions] = useState<AdminTraitOption[]>([]);
  const [programOptions, setProgramOptions] = useState<AdminProgramOption[]>([]);

  // Tab 1: Search + Quick Player Editor
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState<"all" | "locked" | "archived">("all");
  const [searchItems, setSearchItems] = useState<AdminSearchItem[]>([]);
  const [searching, setSearching] = useState(false);

  const [selected, setSelected] = useState<AdminPlayerDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable form state for Tab 1
  const [editRating, setEditRating] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [editAltPositions, setEditAltPositions] = useState("");
  const [editProgramName, setEditProgramName] = useState("");
  const [editAuctionable, setEditAuctionable] = useState(true);
  const [editHidden, setEditHidden] = useState(false);
  const [editPlayStyles, setEditPlayStyles] = useState<PlayStyle[]>([]);
  const [editTraits, setEditTraits] = useState<PlayerTrait[]>([]);
  const [editStats, setEditStats] = useState<Record<string, string>>({});
  const [showDetailedStats, setShowDetailedStats] = useState(false);
  const [applyToPairId, setApplyToPairId] = useState<string | null>(null);

  // Tab 2: Program Batch OVR Offset (multi-select)
  const [batchProgramIds, setBatchProgramIds] = useState<string[]>([]);
  const [batchProgramSearch, setBatchProgramSearch] = useState("");
  const [batchOffset, setBatchOffset] = useState("-1");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchResult, setBatchResult] = useState<{
    dryRun: boolean;
    programIds: string[];
    offset: number;
    totalInProgram: number;
    updated: number;
    restored: number;
    sample: Array<{
      id: string;
      name: string;
      cardName?: string;
      position?: string;
      auctionable?: boolean;
      availableImageKinds?: AvailableImageKind[];
      nameColor?: string;
      ratingColor?: string;
      positionColor?: string;
      playStyles?: PlayStyle[];
      programId?: string;
      from: number;
      to: number;
    }>;
  } | null>(null);

  // Tab 3: Create Custom VN-Only Card
  const [customId, setCustomId] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [customCloneId, setCustomCloneId] = useState("");
  const [customName, setCustomName] = useState("");
  const [customRating, setCustomRating] = useState("123");
  const [customPosition, setCustomPosition] = useState("CM");
  const [customAltPositions, setCustomAltPositions] = useState("");
  const [customProgramName, setCustomProgramName] = useState("");
  const [customAuctionable, setCustomAuctionable] = useState(true);
  const [customPlayStyles, setCustomPlayStyles] = useState<PlayStyle[]>([]);
  const [customTraits, setCustomTraits] = useState<PlayerTrait[]>([]);
  const [customStats, setCustomStats] = useState<Record<string, string>>({});
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [customBusy, setCustomBusy] = useState(false);

  // Tab 4: OVR / Admin Audit Log History
  const [auditLogs, setAuditLogs] = useState<VnAuditLogRecord[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [dbLockTriggerActive, setDbLockTriggerActive] = useState<boolean | null>(
    null,
  );
  const [activeProgramRules, setActiveProgramRules] = useState<
    Array<{
      programId: string;
      label: string;
      ovrOffset: number;
      updatedAt: number;
    }>
  >([]);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await fetch("/api/admin/audit-logs?limit=100");
      if (!res.ok) return;
      const data = (await res.json()) as {
        logs: VnAuditLogRecord[];
        dbLockTriggerActive?: boolean;
        activeRules?: Array<{
          programId: string;
          label: string;
          ovrOffset: number;
          updatedAt: number;
        }>;
      };
      setAuditLogs(data.logs ?? []);
      setDbLockTriggerActive(Boolean(data.dbLockTriggerActive));
      setActiveProgramRules(data.activeRules ?? []);
    } finally {
      setAuditLoading(false);
    }
  }, []);

  const loadOptions = useCallback(async (refresh = false) => {
    const res = await fetch(`/api/admin/options${refresh ? "?refresh=1" : ""}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      playStyles: AdminPlayStyleOption[];
      traits: AdminTraitOption[];
      programs: AdminProgramOption[];
    };
    setPlayStyleOptions(data.playStyles);
    setTraitOptions(data.traits);
    setProgramOptions(data.programs);
  }, []);

  const runSearch = useCallback(
    async (q: string, filter: "all" | "locked" | "archived") => {
      setSearching(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (filter === "locked") params.set("lockedOnly", "1");
        if (filter === "archived") params.set("archivedOnly", "1");
        params.set("limit", "30");
        const res = await fetch(`/api/admin/players?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as { items: AdminSearchItem[] };
        setSearchItems(data.items);
      } finally {
        setSearching(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;
    fetch("/api/admin/options")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            playStyles: AdminPlayStyleOption[];
            traits: AdminTraitOption[];
            programs: AdminProgramOption[];
          } | null,
        ) => {
          if (cancelled || !data) return;
          setPlayStyleOptions(data.playStyles);
          setTraitOptions(data.traits);
          setProgramOptions(data.programs);
        },
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    const handle = window.setTimeout(() => {
      void runSearch(searchQuery, searchFilter);
    }, 180);
    return () => window.clearTimeout(handle);
  }, [authenticated, searchQuery, searchFilter, runSearch]);

  useEffect(() => {
    if (!authenticated || tab !== "history") return;
    void loadAuditLogs();
  }, [authenticated, tab, loadAuditLogs]);

  function hydrateEditor(detail: AdminPlayerDetail) {
    setSelected(detail);
    setEditRating(String(detail.player.rating));
    setEditPosition(detail.player.position ?? "");
    setEditAltPositions(detail.player.altPositions.join(", "));
    setEditProgramName(detail.player.programName ?? "");
    setEditAuctionable(detail.player.auctionable ?? true);
    setEditHidden(detail.vnMeta.archivedAt !== null);
    setEditPlayStyles(detail.player.playStyles);
    setEditTraits(detail.player.traits);
    setEditStats(statsArrayToMap(detail.player.stats));
    setApplyToPairId(detail.siblings[0]?.id ?? null);
  }

  async function selectPlayer(id: string) {
    setLoadingDetail(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/players/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? "Không tải được cầu thủ." });
        return;
      }
      hydrateEditor(data as AdminPlayerDetail);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error ?? "Đăng nhập thất bại.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/session", { method: "DELETE" });
    setAuthenticated(false);
    setSelected(null);
    setSearchItems([]);
  }

  async function handleSavePlayer() {
    if (!selected) return;
    const ratingNum = Number(editRating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 200) {
      setNotice({ kind: "error", text: "OVR phải là số nguyên từ 1 đến 200." });
      return;
    }

    const originalStats = statsArrayToMap(selected.player.stats);
    const statDiff: Record<string, number> = {};
    for (const [key, rawVal] of Object.entries(editStats)) {
      const trimmed = rawVal.trim();
      if (!trimmed) continue;
      const num = Number(trimmed);
      if (!Number.isInteger(num) || num < 1 || num > 250) {
        setNotice({
          kind: "error",
          text: `Chỉ số "${key}" phải là số nguyên từ 1 đến 250.`,
        });
        return;
      }
      if (originalStats[key] !== trimmed) {
        statDiff[key] = num;
      }
    }

    setSaving(true);
    setNotice(null);
    try {
      const altPositions = editAltPositions
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      const res = await fetch(
        `/api/admin/players/${encodeURIComponent(selected.player.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rating: ratingNum,
            position: editPosition.trim().toUpperCase() || undefined,
            altPositions,
            auctionable: editAuctionable,
            programName: editProgramName.trim() || undefined,
            hidden: editHidden,
            playStyles: editPlayStyles,
            traits: editTraits,
            stats: Object.keys(statDiff).length > 0 ? statDiff : undefined,
            applyToPairId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? "Lưu thất bại." });
        return;
      }
      hydrateEditor(data as AdminPlayerDetail);
      const count = Array.isArray(data.updatedIds) ? data.updatedIds.length : 1;
      setNotice({
        kind: "success",
        text: `Đã lưu & khóa VN cho ${count} thẻ (${(data.updatedIds ?? [selected.player.id]).join(", ")}). Cache trang web đã được làm mới ngay.`,
      });
      void runSearch(searchQuery, searchFilter);
    } finally {
      setSaving(false);
    }
  }

  async function handleUnlockPlayer() {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/players/${encodeURIComponent(selected.player.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            unlock: true,
            applyToPairId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? "Mở khóa thất bại." });
        return;
      }
      hydrateEditor(data as AdminPlayerDetail);
      setNotice({
        kind: "success",
        text: "Đã mở khóa VN & khôi phục OVR gốc. Lần sync đêm tiếp theo sẽ cập nhật lại bình thường.",
      });
      void runSearch(searchQuery, searchFilter);
    } finally {
      setSaving(false);
    }
  }

  function toggleBatchProgram(id: string) {
    setBatchProgramIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setBatchResult(null);
  }

  async function handleBatchProgram(dryRun: boolean, overrideOffset?: number) {
    const offsetNum = overrideOffset ?? Number(batchOffset);
    if (batchProgramIds.length === 0) {
      setNotice({ kind: "error", text: "Vui lòng chọn ít nhất 1 sự kiện." });
      return;
    }
    if (!Number.isInteger(offsetNum)) {
      setNotice({ kind: "error", text: "Độ lệch OVR không hợp lệ." });
      return;
    }
    setBatchBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/program-offset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programIds: batchProgramIds,
          offset: offsetNum,
          dryRun,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? "Chạy cập nhật hàng loạt thất bại." });
        return;
      }
      setBatchResult(data);
      if (!dryRun) {
        setNotice({
          kind: "success",
          text:
            offsetNum === 0
              ? `Đã reset & mở khóa ${data.restored} thẻ thuộc ${batchProgramIds.length} sự kiện về OVR gốc.`
              : `Đã cập nhật ${data.updated} thẻ (${offsetNum > 0 ? `+${offsetNum}` : offsetNum} OVR) thuộc ${batchProgramIds.length} sự kiện.`,
        });
        void loadOptions(true);
      }
    } finally {
      setBatchBusy(false);
    }
  }

  async function handlePrefillClone() {
    const id = customCloneId.trim();
    if (!id) return;
    setCustomBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/players/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? `Không tìm thấy thẻ ${id}.` });
        return;
      }
      const p = (data as AdminPlayerDetail).player;
      setCustomName(p.name);
      setCustomSlug((prev) => prev || p.slug);
      setCustomPosition(p.position ?? "CM");
      setCustomAltPositions(p.altPositions.join(", "));
      setCustomProgramName(p.programName ?? "");
      setCustomPlayStyles(p.playStyles);
      setCustomTraits(p.traits);
      setCustomStats(statsArrayToMap(p.stats));
      setNotice({
        kind: "success",
        text: `Đã nạp dữ liệu gốc từ ${p.name} (#${p.id}, OVR ${p.rating}).`,
      });
    } finally {
      setCustomBusy(false);
    }
  }

  async function handleCreateCustomPlayer(e: FormEvent) {
    e.preventDefault();
    const ratingNum = Number(customRating);
    if (!/^\d+$/.test(customId.trim())) {
      setNotice({ kind: "error", text: "ID thẻ mới phải là chuỗi số (vd 30917009)." });
      return;
    }
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 200) {
      setNotice({ kind: "error", text: "OVR phải là số nguyên từ 1 đến 200." });
      return;
    }

    const statsPayload: Record<string, number> = {};
    for (const [k, v] of Object.entries(customStats)) {
      const trimmed = v.trim();
      if (!trimmed) continue;
      const n = Number(trimmed);
      if (Number.isInteger(n) && n >= 1 && n <= 250) {
        statsPayload[k] = n;
      }
    }

    setCustomBusy(true);
    setNotice(null);
    try {
      const payload = {
        id: customId.trim(),
        slug:
          customSlug.trim() ||
          customName
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") ||
          customId.trim(),
        cloneFromId: customCloneId.trim() || undefined,
        name: customName.trim() || undefined,
        rating: ratingNum,
        position: customPosition.trim().toUpperCase() || undefined,
        altPositions: customAltPositions
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        programName: customProgramName.trim() || undefined,
        auctionable: customAuctionable,
        playStyles: customPlayStyles,
        traits: customTraits,
        stats: Object.keys(statsPayload).length > 0 ? statsPayload : undefined,
        images: customCloneId.trim()
          ? { cloneArtFromId: customCloneId.trim() }
          : undefined,
      };

      const form = new FormData();
      form.set("payload", JSON.stringify(payload));
      if (customFile) {
        form.set("compositeFile", customFile);
      }

      const res = await fetch("/api/admin/custom-player", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error ?? "Tạo thẻ thất bại." });
        return;
      }
      setNotice({
        kind: "success",
        text: `Đã tạo thẻ VN #${data.player.id} (${data.player.name} — OVR ${data.player.rating}) và khóa VN thành công!`,
      });
      setCustomFile(null);
      setTab("edit");
      setSearchQuery(data.player.id);
      void selectPlayer(data.player.id);
    } finally {
      setCustomBusy(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Unconfigured or unauthenticated gate
  // ---------------------------------------------------------------------------
  if (!configured) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="size-5" />
              Chưa cấu hình ADMIN_SECRET
            </CardTitle>
            <CardDescription>
              Để bảo vệ trang quản trị, hãy thêm biến môi trường{" "}
              <code className="bg-muted rounded px-1 py-0.5 text-xs">
                ADMIN_SECRET
              </code>{" "}
              (tối thiểu 6 ký tự) vào{" "}
              <code className="bg-muted rounded px-1 py-0.5 text-xs">
                .env.local
              </code>{" "}
              hoặc Vercel Project Settings → Environment Variables, rồi khởi
              động lại / deploy lại.
            </CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-sm items-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="size-5" />
              Đăng nhập Quản trị VN
            </CardTitle>
            <CardDescription>
              Nhập mật khẩu <code className="text-xs">ADMIN_SECRET</code> để sửa
              nhanh OVR, chỉ số, PlayStyle, Chỉ số ẩn và thẻ độc quyền VN.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {activeProgramRules.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                <div className="mb-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  Quy tắc tự động chỉnh OVR khi sync ({activeProgramRules.length} mùa đang bật):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProgramRules.map((rule) => (
                    <Badge
                      key={rule.programId}
                      variant="outline"
                      className="border-emerald-500/40 bg-background gap-1 font-normal text-[11px]"
                    >
                      <span>{rule.label}</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {rule.ovrOffset > 0 ? `+${rule.ovrOffset}` : rule.ovrOffset}
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="admin-password">Mật khẩu Admin</Label>
                <Input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập ADMIN_SECRET..."
                  autoFocus
                  required
                />
              </div>
              {authError && (
                <p className="text-destructive text-xs font-medium">{authError}</p>
              )}
              <Button type="submit" disabled={authLoading}>
                {authLoading ? "Đang kiểm tra..." : "Đăng nhập"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  const isEditGk = editPosition.trim().toUpperCase() === "GK";
  const statGroups = isEditGk ? GK_DETAIL_STAT_GROUPS : DETAIL_STAT_GROUPS;
  const statGroupNamesVi = isEditGk ? GK_STAT_GROUP_NAME_VI : STAT_GROUP_NAME_VI;

  const isCustomGk = customPosition.trim().toUpperCase() === "GK";
  const customStatGroups = isCustomGk
    ? GK_DETAIL_STAT_GROUPS
    : DETAIL_STAT_GROUPS;
  const customStatGroupNamesVi = isCustomGk
    ? GK_STAT_GROUP_NAME_VI
    : STAT_GROUP_NAME_VI;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5 pb-14">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading flex items-center gap-2 text-xl font-semibold">
            <Sparkles className="text-amber-500 size-5" />
            Quản trị FC Mobile VN
          </h1>
          <p className="text-muted-foreground text-xs">
            Mọi thay đổi được lưu thẳng Neon Postgres, tự khóa{" "}
            <code className="text-[11px]">vn_locked_at</code> (sync RenderZ không
            ghi đè) và làm mới cache tức thì.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/players">
              Xem danh sách
              <ExternalLink className="ml-1.5 size-3.5" />
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="mr-1.5 size-3.5" />
            Đăng xuất
          </Button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b pb-2">
        <Button
          size="sm"
          variant={tab === "edit" ? "default" : "ghost"}
          onClick={() => setTab("edit")}
        >
          <Search className="mr-1.5 size-3.5" />
          Sửa nhanh cầu thủ
        </Button>
        <Button
          size="sm"
          variant={tab === "program" ? "default" : "ghost"}
          onClick={() => setTab("program")}
        >
          <Layers className="mr-1.5 size-3.5" />
          Chỉnh OVR theo sự kiện
        </Button>
        <Button
          size="sm"
          variant={tab === "custom" ? "default" : "ghost"}
          onClick={() => setTab("custom")}
        >
          <Plus className="mr-1.5 size-3.5" />
          Tạo thẻ độc quyền VN
        </Button>
        <Button
          size="sm"
          variant={tab === "history" ? "default" : "ghost"}
          onClick={() => setTab("history")}
        >
          <History className="mr-1.5 size-3.5" />
          Lịch sử OVR
        </Button>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={cn(
            "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium",
            notice.kind === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive",
          )}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="opacity-70 hover:opacity-100"
            onClick={() => setNotice(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: QUICK PLAYER EDITOR                                          */}
      {/* =================================================================== */}
      {tab === "edit" && (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          {/* Left column: Search & Results */}
          <Card className="flex h-fit flex-col">
            <CardHeader className="pb-3">
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 size-4" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo ID (vd 24055985) hoặc tên..."
                  className="pl-8 text-sm"
                />
              </div>
              <div className="mt-2 flex gap-1">
                {(
                  [
                    ["all", "Tất cả"],
                    ["locked", "Đã khóa VN"],
                    ["archived", "Đang ẩn"],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={searchFilter === key ? "secondary" : "ghost"}
                    className="h-7 flex-1 text-xs"
                    onClick={() => setSearchFilter(key)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="max-h-[65vh] overflow-y-auto pt-0">
              {searching && searchItems.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-xs">
                  Đang tìm...
                </p>
              ) : searchItems.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-xs">
                  Không có kết quả.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {searchItems.map((item) => {
                    const isSelected = selected?.player.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void selectPlayer(item.id)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors",
                          isSelected
                            ? "border-primary bg-primary/10"
                            : "hover:bg-muted/60",
                        )}
                      >
                        <div className="w-11 shrink-0">
                          <PlayerCardArt
                            id={item.id}
                            kinds={item.availableImageKinds}
                            displayName={item.cardName ?? item.name}
                            rating={item.rating}
                            position={item.position ?? undefined}
                            auctionable={item.auctionable ?? undefined}
                            nameColor={item.nameColor ?? undefined}
                            ratingColor={item.ratingColor ?? undefined}
                            positionColor={item.positionColor ?? undefined}
                            playStyles={item.playStyles}
                            size={44}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">
                              {item.name}
                            </span>
                          </div>
                          <div className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-semibold text-foreground">
                              OVR {item.rating}
                            </span>
                            <span>{item.position ?? "?"}</span>
                            <span>#{item.id}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {item.vnLockedAt !== null && (
                              <Badge
                                variant="secondary"
                                className="h-4 bg-amber-500/15 px-1.5 text-[10px] text-amber-600 dark:text-amber-400"
                              >
                                Đã khóa VN
                              </Badge>
                            )}
                            {item.archivedAt !== null && (
                              <Badge
                                variant="destructive"
                                className="h-4 px-1.5 text-[10px]"
                              >
                                Đã ẩn
                              </Badge>
                            )}
                            {item.playStyles.length > 0 && (
                              <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                                {item.playStyles.length} PlayStyle
                              </Badge>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right column: Full Editor */}
          <Card>
            {loadingDetail ? (
              <CardContent className="text-muted-foreground py-16 text-center text-sm">
                Đang tải chi tiết cầu thủ...
              </CardContent>
            ) : !selected ? (
              <CardContent className="text-muted-foreground py-16 text-center text-sm">
                Chọn một cầu thủ ở cột bên trái (hoặc gõ ID như{" "}
                <code className="bg-muted rounded px-1.5 py-0.5 text-xs">
                  24055985
                </code>
                ) để sửa nhanh OVR, PlayStyle, Chỉ số ẩn và chỉ số gốc.
              </CardContent>
            ) : (
              <CardContent className="flex flex-col gap-5 pt-5">
                {/* Player Header + Live Card Preview */}
                <div className="flex flex-wrap items-start gap-4">
                  <div className="w-28 shrink-0">
                    <PlayerCardArt
                      id={selected.player.id}
                      kinds={selected.player.availableImageKinds}
                      displayName={selected.player.cardName ?? selected.player.name}
                      rating={Number(editRating) || selected.player.rating}
                      position={editPosition || selected.player.position}
                      auctionable={editAuctionable}
                      nameColor={selected.player.nameColor}
                      ratingColor={selected.player.ratingColor}
                      positionColor={selected.player.positionColor}
                      playStyles={editPlayStyles}
                      size={112}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-lg font-bold">
                        {selected.player.name}
                      </h2>
                      <Badge variant="outline" className="font-mono text-xs">
                        #{selected.player.id}
                      </Badge>
                      {selected.vnMeta.vnLockedAt !== null && (
                        <Badge className="bg-amber-500 text-black hover:bg-amber-500">
                          <Lock className="mr-1 size-3" />
                          Đã khóa VN
                        </Badge>
                      )}
                      {selected.vnMeta.vnBaseRating !== null && (
                        <Badge variant="secondary">
                          OVR gốc: {selected.vnMeta.vnBaseRating}
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {selected.player.programName ?? selected.player.programId ?? "—"} ·{" "}
                      {selected.player.clubName ?? "—"} ·{" "}
                      {selected.player.nationName ?? "—"}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Button variant="outline" size="sm" className="h-7 text-xs" asChild>
                        <Link
                          href={`/players/${selected.player.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Mở trang thẻ
                          <ExternalLink className="ml-1 size-3" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant={editHidden ? "destructive" : "outline"}
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => setEditHidden((v) => !v)}
                      >
                        {editHidden ? (
                          <>
                            <EyeOff className="mr-1 size-3" />
                            Đang ẩn khỏi danh sách
                          </>
                        ) : (
                          <>
                            <Eye className="mr-1 size-3" />
                            Đang hiển thị
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Sibling Pair Sync Toggle */}
                {selected.siblings.length > 0 && (
                  <div className="bg-muted/50 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs">
                    <span className="font-medium">Thẻ song sinh cùng sự kiện:</span>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={applyToPairId !== null}
                        onChange={(e) =>
                          setApplyToPairId(
                            e.target.checked ? selected.siblings[0]!.id : null,
                          )
                        }
                      />
                      <span>
                        Áp dụng đồng thời OVR / PlayStyle / Chỉ số ẩn / Chỉ số cho{" "}
                        <strong className="font-mono">
                          #{selected.siblings[0]!.id}
                        </strong>{" "}
                        (
                        {selected.siblings[0]!.auctionable === false
                          ? "Không giao dịch được"
                          : "Giao dịch được"}
                        )
                      </span>
                    </label>
                  </div>
                )}

                {/* Core Fields */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="edit-rating" className="text-xs">
                      OVR
                    </Label>
                    <Input
                      id="edit-rating"
                      type="number"
                      min={1}
                      max={200}
                      value={editRating}
                      onChange={(e) => setEditRating(e.target.value)}
                      className="h-9 font-mono text-base font-bold"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="edit-pos" className="text-xs">
                      Vị trí chính
                    </Label>
                    <Input
                      id="edit-pos"
                      value={editPosition}
                      onChange={(e) => setEditPosition(e.target.value)}
                      placeholder="ST, CM, CB..."
                      className="h-9 uppercase"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="edit-alt-pos" className="text-xs">
                      Vị trí phụ (dấu phẩy)
                    </Label>
                    <Input
                      id="edit-alt-pos"
                      value={editAltPositions}
                      onChange={(e) => setEditAltPositions(e.target.value)}
                      placeholder="CF, CAM"
                      className="h-9 uppercase"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Giao dịch</Label>
                    <Button
                      type="button"
                      variant={editAuctionable ? "secondary" : "outline"}
                      className="h-9 text-xs"
                      onClick={() => setEditAuctionable((v) => !v)}
                    >
                      {editAuctionable ? "Giao dịch được" : "Không giao dịch được"}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor="edit-program" className="text-xs">
                    Tên sự kiện hiển thị
                  </Label>
                  <Input
                    id="edit-program"
                    value={editProgramName}
                    onChange={(e) => setEditProgramName(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>

                <Separator />

                {/* PlayStyles & Traits Visual Picker */}
                <PlayStyleTraitPicker
                  playerId={selected.player.id}
                  playStyles={editPlayStyles}
                  traits={editTraits}
                  availablePlayStyles={playStyleOptions}
                  availableTraits={traitOptions}
                  onChangePlayStyles={setEditPlayStyles}
                  onChangeTraits={setEditTraits}
                />

                <Separator />

                {/* Base Stats: 6 main groups + collapsible 29 sub-stats */}
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">
                        Chỉ số gốc (6 chỉ số chính & 29 chỉ số chi tiết)
                      </h3>
                      <p className="text-muted-foreground text-xs">
                        Chỉ số nào thay đổi mới được ghi đè vào DB.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setShowDetailedStats((v) => !v)}
                    >
                      {showDetailedStats
                        ? "Thu gọn 29 chỉ số chi tiết"
                        : "Mở 29 chỉ số chi tiết"}
                    </Button>
                  </div>

                  {/* 6 main group stats */}
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {statGroups.map((group) => (
                      <div
                        key={group.key}
                        className="bg-muted/30 flex flex-col gap-1 rounded-lg border p-2"
                      >
                        <Label
                          htmlFor={`stat-${group.key}`}
                          className="text-muted-foreground text-[11px] font-semibold"
                        >
                          {statGroupNamesVi[group.key] ?? group.name}
                        </Label>
                        <Input
                          id={`stat-${group.key}`}
                          type="number"
                          min={1}
                          max={250}
                          value={editStats[group.key] ?? ""}
                          onChange={(e) =>
                            setEditStats((prev) => ({
                              ...prev,
                              [group.key]: e.target.value,
                            }))
                          }
                          className="h-8 font-mono text-sm font-bold"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Detailed sub-stats */}
                  {showDetailedStats && (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {statGroups.map((group) => (
                        <div
                          key={group.key}
                          className="flex flex-col gap-1.5 rounded-lg border p-2.5"
                        >
                          <div className="text-xs font-semibold">
                            {statGroupNamesVi[group.key] ?? group.name}
                          </div>
                          {group.children.map((child) => (
                            <div
                              key={child.key}
                              className="flex items-center justify-between gap-2"
                            >
                              <Label
                                htmlFor={`stat-${child.key}`}
                                className="text-muted-foreground text-xs"
                              >
                                {statLabel(child.key, "vi")}
                              </Label>
                              <Input
                                id={`stat-${child.key}`}
                                type="number"
                                min={1}
                                max={250}
                                value={editStats[child.key] ?? ""}
                                onChange={(e) =>
                                  setEditStats((prev) => ({
                                    ...prev,
                                    [child.key]: e.target.value,
                                  }))
                                }
                                className="h-7 w-16 px-2 text-right font-mono text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sticky Save / Unlock Actions */}
                <div className="bg-background/95 sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 shadow-sm backdrop-blur">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || selected.vnMeta.vnLockedAt === null}
                    onClick={() => void handleUnlockPlayer()}
                  >
                    <RotateCcw className="mr-1.5 size-3.5" />
                    Mở khóa & về OVR gốc
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSavePlayer()}
                  >
                    <Save className="mr-1.5 size-3.5" />
                    {saving ? "Đang lưu..." : "Lưu & Khóa VN"}
                  </Button>
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: PROGRAM BATCH OVR OFFSET (MULTI-SELECT)                      */}
      {/* =================================================================== */}
      {tab === "program" && (() => {
        const needle = batchProgramSearch.trim().toLowerCase();
        const filteredPrograms = needle
          ? programOptions.filter(
              (p) =>
                p.label.toLowerCase().includes(needle) ||
                p.id.toLowerCase().includes(needle),
            )
          : programOptions;
        const selectedSet = new Set(batchProgramIds);
        const programById = new Map(programOptions.map((p) => [p.id, p]));
        const selectedCardTotal = batchProgramIds.reduce(
          (sum, id) => sum + (programById.get(id)?.totalCount ?? 0),
          0,
        );
        const offsetOptions = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];

        return (
          <Card className="max-w-4xl">
            <CardHeader>
              <CardTitle className="text-base">
                Chỉnh lệch OVR hàng loạt theo Sự kiện
              </CardTitle>
              <CardDescription>
                Chọn một hoặc nhiều sự kiện cùng lúc. Hệ thống tính theo OVR gốc{" "}
                <code className="text-xs">vn_base_rating</code> nên bấm nhiều
                lần không bị cộng dồn, đồng thời{" "}
                <strong>tự lưu quy tắc cho sync</strong> để thẻ mới cùng mùa tự
                động cộng/trừ OVR theo mức này. Bấm{" "}
                <strong>Reset về OVR gốc</strong> để trả về OVR ban đầu, mở
                khóa và tắt quy tắc tự động.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {programOptions.some((p) => p.autoOvrOffset !== null) && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-xs">
                  <div className="mb-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                    Quy tắc tự động khi sync thẻ mới (đang bật):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {programOptions
                      .filter((p) => p.autoOvrOffset !== null)
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleBatchProgram(p.id)}
                          className="border-emerald-500/40 bg-background hover:bg-emerald-500/10 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium"
                        >
                          <span>{p.label}</span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {p.autoOvrOffset! > 0
                              ? `+${p.autoOvrOffset}`
                              : p.autoOvrOffset}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
              {/* Program multi-select */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="batch-program-search" className="text-xs font-semibold">
                    Chọn sự kiện ({batchProgramIds.length} đã chọn · {selectedCardTotal} thẻ)
                  </Label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => {
                        const next = new Set(batchProgramIds);
                        for (const p of filteredPrograms) next.add(p.id);
                        setBatchProgramIds([...next]);
                        setBatchResult(null);
                      }}
                    >
                      Chọn tất cả đang lọc
                    </button>
                    {batchProgramIds.length > 0 && (
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          setBatchProgramIds([]);
                          setBatchResult(null);
                        }}
                      >
                        Bỏ chọn hết
                      </button>
                    )}
                  </div>
                </div>

                {/* Selected chips */}
                {batchProgramIds.length > 0 && (
                  <div className="bg-muted/40 flex flex-wrap gap-1.5 rounded-lg border p-2">
                    {batchProgramIds.map((id) => {
                      const info = programById.get(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggleBatchProgram(id)}
                          className="border-primary/40 bg-primary/10 text-primary inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium hover:opacity-80"
                        >
                          <span>{info?.label ?? id}</span>
                          <span className="opacity-70">✕</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <Input
                  id="batch-program-search"
                  value={batchProgramSearch}
                  onChange={(e) => setBatchProgramSearch(e.target.value)}
                  placeholder="Tìm tên sự kiện hoặc mã PROGRAM_..."
                  className="h-8 text-xs"
                />

                <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
                  {filteredPrograms.map((prog) => {
                    const checked = selectedSet.has(prog.id);
                    return (
                      <label
                        key={prog.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                          checked
                            ? "border-primary bg-primary/10 font-medium"
                            : "border-transparent hover:bg-muted/60",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBatchProgram(prog.id)}
                          className="accent-primary size-3.5 shrink-0"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {prog.label}
                          <span className="text-muted-foreground ml-1 font-mono text-[10px]">
                            ({prog.totalCount})
                          </span>
                        </span>
                        {prog.autoOvrOffset !== null && (
                          <Badge
                            variant="secondary"
                            className="h-4 shrink-0 bg-emerald-500/15 px-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-300"
                          >
                            Auto {prog.autoOvrOffset > 0 ? `+${prog.autoOvrOffset}` : prog.autoOvrOffset}
                          </Badge>
                        )}
                        {prog.lockedCount > 0 && (
                          <Badge
                            variant="secondary"
                            className="h-4 shrink-0 bg-amber-500/15 px-1 text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            {prog.lockedCount} VN
                          </Badge>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Preset OVR offset select + actions */}
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex w-44 flex-col gap-1.5">
                  <Label htmlFor="batch-offset" className="text-xs font-semibold">
                    Độ lệch OVR
                  </Label>
                  <select
                    id="batch-offset"
                    value={batchOffset}
                    onChange={(e) => {
                      setBatchOffset(e.target.value);
                      setBatchResult(null);
                    }}
                    className="border-input bg-background h-9 rounded-md border px-2.5 font-mono text-sm font-semibold"
                  >
                    {offsetOptions.map((val) => (
                      <option key={val} value={String(val)}>
                        {val > 0 ? `+${val} OVR` : `${val} OVR`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={batchBusy || batchProgramIds.length === 0}
                    onClick={() => void handleBatchProgram(true)}
                  >
                    Xem trước thay đổi
                  </Button>
                  <Button
                    type="button"
                    disabled={batchBusy || batchProgramIds.length === 0}
                    onClick={() => void handleBatchProgram(false)}
                  >
                    <Check className="mr-1.5 size-4" />
                    {batchBusy
                      ? "Đang chạy..."
                      : `Áp dụng (${batchProgramIds.length} sự kiện)`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={batchBusy || batchProgramIds.length === 0}
                    onClick={() => void handleBatchProgram(false, 0)}
                  >
                    <RotateCcw className="mr-1.5 size-3.5" />
                    Reset về OVR gốc
                  </Button>
                </div>
              </div>

              {batchResult && (
                <div className="bg-muted/40 flex flex-col gap-3 rounded-lg border p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold">
                      {batchResult.dryRun ? "Kết quả xem trước" : "Đã áp dụng"} (
                      {batchResult.programIds.length} sự kiện ·{" "}
                      {batchResult.offset === 0
                        ? "Reset OVR gốc"
                        : batchResult.offset > 0
                          ? `+${batchResult.offset} OVR`
                          : `${batchResult.offset} OVR`}
                      ): Tổng {batchResult.totalInProgram} thẻ · Cập nhật:{" "}
                      {batchResult.updated} · Khôi phục: {batchResult.restored}
                    </div>
                    {batchResult.sample.length > 0 && (
                      <span className="text-muted-foreground text-[11px]">
                        {batchResult.sample.length} thẻ OVR cao nhất đại diện
                      </span>
                    )}
                  </div>
                  {batchResult.sample.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {batchResult.sample.map((row) => {
                        const delta = row.to - row.from;
                        const deltaLabel =
                          delta > 0
                            ? `+${delta}`
                            : delta < 0
                              ? `${delta}`
                              : "0";
                        const kinds = row.availableImageKinds ?? [];
                        const displayName = row.cardName ?? row.name;
                        return (
                          <div
                            key={row.id}
                            className="bg-card flex flex-col gap-2.5 rounded-xl border p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/players/${row.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="hover:text-primary block truncate text-xs font-bold transition-colors"
                                >
                                  {row.name}
                                </Link>
                                <div className="text-muted-foreground mt-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                                  <span>#{row.id}</span>
                                  {row.position && (
                                    <Badge
                                      variant="secondary"
                                      className="h-4 px-1 font-sans text-[10px] font-semibold"
                                    >
                                      {row.position}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                              <Badge
                                variant="outline"
                                className={
                                  delta > 0
                                    ? "border-emerald-500/50 bg-emerald-500/10 font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                                    : delta < 0
                                      ? "border-amber-500/50 bg-amber-500/10 font-mono text-[11px] font-bold text-amber-600 dark:text-amber-300"
                                      : "font-mono text-[11px]"
                                }
                              >
                                {row.from} → {row.to} ({deltaLabel})
                              </Badge>
                            </div>

                            <div className="flex items-center justify-center gap-3 pt-0.5">
                              {/* Before card */}
                              <div className="flex flex-col items-center gap-1">
                                <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
                                  Trước · {row.from}
                                </span>
                                <div className="w-[100px] opacity-85">
                                  <PlayerCardArt
                                    id={row.id}
                                    kinds={kinds}
                                    displayName={displayName}
                                    rating={row.from}
                                    position={row.position}
                                    auctionable={row.auctionable}
                                    nameColor={row.nameColor}
                                    ratingColor={row.ratingColor}
                                    positionColor={row.positionColor}
                                    playStyles={row.playStyles}
                                    size={100}
                                  />
                                </div>
                              </div>

                              <div className="text-muted-foreground flex flex-col items-center gap-1 pt-4">
                                <ArrowRight className="size-4" />
                              </div>

                              {/* After card */}
                              <div className="flex flex-col items-center gap-1">
                                <span className="text-primary text-[10px] font-semibold tracking-wider uppercase">
                                  Sau · {row.to}
                                </span>
                                <div className="w-[100px]">
                                  <PlayerCardArt
                                    id={row.id}
                                    kinds={kinds}
                                    displayName={displayName}
                                    rating={row.to}
                                    position={row.position}
                                    auctionable={row.auctionable}
                                    nameColor={row.nameColor}
                                    ratingColor={row.ratingColor}
                                    positionColor={row.positionColor}
                                    playStyles={row.playStyles}
                                    size={100}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

      {/* =================================================================== */}
      {/* TAB 3: CREATE CUSTOM VN-ONLY CARD                                   */}
      {/* =================================================================== */}
      {tab === "custom" && (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle className="text-base">
              Tạo thẻ độc quyền FC Mobile VN (không có trên RenderZ)
            </CardTitle>
            <CardDescription>
              Nhập <strong>ID thẻ gốc</strong> cùng cầu thủ (ví dụ Gerrard{" "}
              <code className="text-xs">30919783</code>) rồi bấm{" "}
              <em>Nạp thẻ gốc</em> để tự kế thừa tiểu sử, quốc tịch, CLB, chỉ số
              và ảnh. Có thể tải lên 1 ảnh thẻ trọn bộ (PNG/WebP) lên thẳng R2.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {activeProgramRules.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                <div className="mb-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  Quy tắc tự động chỉnh OVR khi sync ({activeProgramRules.length} mùa đang bật):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProgramRules.map((rule) => (
                    <Badge
                      key={rule.programId}
                      variant="outline"
                      className="border-emerald-500/40 bg-background gap-1 font-normal text-[11px]"
                    >
                      <span>{rule.label}</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {rule.ovrOffset > 0 ? `+${rule.ovrOffset}` : rule.ovrOffset}
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            <form
              onSubmit={handleCreateCustomPlayer}
              className="flex flex-col gap-4"
            >
              {/* Clone helper */}
              <div className="bg-muted/40 flex flex-wrap items-end gap-2 rounded-lg border p-3">
                <div className="flex min-w-44 flex-1 flex-col gap-1">
                  <Label htmlFor="custom-clone-id" className="text-xs">
                    Sao chép từ ID thẻ có sẵn (tùy chọn)
                  </Label>
                  <Input
                    id="custom-clone-id"
                    value={customCloneId}
                    onChange={(e) => setCustomCloneId(e.target.value)}
                    placeholder="Ví dụ: 30919783"
                    className="h-9 font-mono"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9"
                  disabled={customBusy || !customCloneId.trim()}
                  onClick={() => void handlePrefillClone()}
                >
                  Nạp dữ liệu thẻ gốc
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-id" className="text-xs">
                    ID thẻ mới *
                  </Label>
                  <Input
                    id="custom-id"
                    value={customId}
                    onChange={(e) => setCustomId(e.target.value)}
                    placeholder="30917009"
                    className="font-mono"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-slug" className="text-xs">
                    Đường dẫn (slug)
                  </Label>
                  <Input
                    id="custom-slug"
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    placeholder="gerrard"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-rating" className="text-xs">
                    OVR *
                  </Label>
                  <Input
                    id="custom-rating"
                    type="number"
                    min={1}
                    max={200}
                    value={customRating}
                    onChange={(e) => setCustomRating(e.target.value)}
                    className="font-mono font-bold"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-pos" className="text-xs">
                    Vị trí
                  </Label>
                  <Input
                    id="custom-pos"
                    value={customPosition}
                    onChange={(e) => setCustomPosition(e.target.value)}
                    placeholder="CM"
                    className="uppercase"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-name" className="text-xs">
                    Tên cầu thủ
                  </Label>
                  <Input
                    id="custom-name"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Steven Gerrard"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-program" className="text-xs">
                    Tên sự kiện
                  </Label>
                  <Input
                    id="custom-program"
                    value={customProgramName}
                    onChange={(e) => setCustomProgramName(e.target.value)}
                    placeholder="Premier Legends Match"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="custom-alt" className="text-xs">
                    Vị trí phụ
                  </Label>
                  <Input
                    id="custom-alt"
                    value={customAltPositions}
                    onChange={(e) => setCustomAltPositions(e.target.value)}
                    placeholder="CDM, CAM"
                    className="uppercase"
                  />
                </div>
              </div>

              {/* Composite image upload */}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="custom-file" className="text-xs">
                  Ảnh thẻ trọn bộ PNG/WebP (tùy chọn — bỏ trống sẽ tự copy ảnh từ
                  thẻ gốc)
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="custom-file"
                    type="file"
                    accept="image/png,image/webp,image/jpeg,image/avif"
                    onChange={(e) => setCustomFile(e.target.files?.[0] ?? null)}
                    className="max-w-sm text-xs"
                  />
                  <Button
                    type="button"
                    variant={customAuctionable ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => setCustomAuctionable((v) => !v)}
                  >
                    {customAuctionable ? "Giao dịch được" : "Không giao dịch"}
                  </Button>
                </div>
              </div>

              {/* 6 main stats */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {customStatGroups.map((group) => (
                  <div
                    key={group.key}
                    className="bg-muted/30 flex flex-col gap-1 rounded-lg border p-2"
                  >
                    <Label className="text-muted-foreground text-[11px] font-semibold">
                      {customStatGroupNamesVi[group.key] ?? group.name}
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={250}
                      value={customStats[group.key] ?? ""}
                      onChange={(e) =>
                        setCustomStats((prev) => ({
                          ...prev,
                          [group.key]: e.target.value,
                        }))
                      }
                      className="h-8 font-mono text-sm font-bold"
                    />
                  </div>
                ))}
              </div>

              <Separator />

              <PlayStyleTraitPicker
                playerId={customCloneId.trim() || customId.trim() || "0"}
                playStyles={customPlayStyles}
                traits={customTraits}
                availablePlayStyles={playStyleOptions}
                availableTraits={traitOptions}
                onChangePlayStyles={setCustomPlayStyles}
                onChangeTraits={setCustomTraits}
              />

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={customBusy}>
                  <Upload className="mr-1.5 size-4" />
                  {customBusy ? "Đang tạo thẻ..." : "Tạo & Khóa thẻ VN"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 4: OVR / ADMIN AUDIT LOGS */}
      {tab === "history" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4" />
                Lịch sử thay đổi OVR &amp; Admin VN
              </CardTitle>
              <CardDescription className="text-xs">
                Ghi nhận mọi thao tác chỉnh OVR theo sự kiện, sửa cầu thủ, mở khóa, tạo thẻ VN và CLI{" "}
                <code>vn:apply</code>.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {dbLockTriggerActive !== null && (
                <Badge
                  variant={dbLockTriggerActive ? "secondary" : "destructive"}
                  className="gap-1 text-[11px]"
                >
                  <ShieldCheck className="size-3.5" />
                  {dbLockTriggerActive
                    ? "DB Trigger bảo vệ vn_locked_at: Đang bật"
                    : "DB Trigger chưa bật"}
                </Badge>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={auditLoading}
                onClick={() => void loadAuditLogs()}
              >
                <RefreshCw
                  className={cn("mr-1.5 size-3.5", auditLoading && "animate-spin")}
                />
                Làm mới
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {activeProgramRules.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                <div className="mb-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  Quy tắc tự động chỉnh OVR khi sync ({activeProgramRules.length} mùa đang bật):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProgramRules.map((rule) => (
                    <Badge
                      key={rule.programId}
                      variant="outline"
                      className="border-emerald-500/40 bg-background gap-1 font-normal text-[11px]"
                    >
                      <span>{rule.label}</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {rule.ovrOffset > 0 ? `+${rule.ovrOffset}` : rule.ovrOffset}
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {auditLoading && auditLogs.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-xs">
                Đang tải lịch sử...
              </p>
            ) : auditLogs.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-xs">
                Chưa có bản ghi lịch sử nào. Mọi thay đổi từ bây giờ sẽ được tự động lưu tại đây.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground border-b">
                    <tr>
                      <th className="px-3 py-2 font-medium">Thời gian (VN)</th>
                      <th className="px-3 py-2 font-medium">Thao tác</th>
                      <th className="px-3 py-2 font-medium">Chi tiết</th>
                      <th className="px-3 py-2 text-right font-medium">OVR / Offset</th>
                      <th className="px-3 py-2 text-right font-medium">Số thẻ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/30">
                        <td className="text-muted-foreground whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                          {formatAuditTime(log.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <Badge variant="outline" className="text-[11px]">
                            {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{log.summary}</div>
                          {log.programIds.length > 0 && (
                            <div className="text-muted-foreground mt-0.5 font-mono text-[10px]">
                              {log.programIds.join(", ")}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono">
                          {log.ovrOffset !== null ? (
                            <span className="font-semibold">
                              {log.ovrOffset > 0 ? `+${log.ovrOffset}` : log.ovrOffset}
                            </span>
                          ) : log.previousRating !== null && log.newRating !== null ? (
                            <span>
                              {log.previousRating} → <strong>{log.newRating}</strong>
                            </span>
                          ) : log.newRating !== null ? (
                            <strong>{log.newRating}</strong>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono">
                          {log.affectedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </main>
  );
}
