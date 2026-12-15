"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { PlayerImage } from "@/components/players/player-image";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { displayPlayStyleLabel, displayTraitLabel } from "@/lib/display";
import {
  playStyleImageKind,
  sortPlayStylesByLevelDesc,
  traitImageKind,
  type PlayerTrait,
  type PlayStyle,
} from "@/lib/domain/player";
import { cn } from "@/lib/utils";
import type {
  AdminPlayStyleOption,
  AdminTraitOption,
} from "@/app/api/admin/options/route";

function playStyleVi(option: { id?: string; key?: string; name?: string }): string {
  return displayPlayStyleLabel(option, "vi") ?? option.name ?? option.key ?? option.id ?? "";
}

function traitVi(option: { id?: string; key?: string; name?: string }): string {
  return displayTraitLabel(option, "vi") ?? option.name ?? option.key ?? option.id ?? "";
}

export function PlayStyleTraitPicker({
  playerId,
  playStyles,
  traits,
  availablePlayStyles,
  availableTraits,
  onChangePlayStyles,
  onChangeTraits,
}: {
  playerId: string;
  playStyles: PlayStyle[];
  traits: PlayerTrait[];
  availablePlayStyles: AdminPlayStyleOption[];
  availableTraits: AdminTraitOption[];
  onChangePlayStyles: (next: PlayStyle[]) => void;
  onChangeTraits: (next: PlayerTrait[]) => void;
}) {
  const [psSearch, setPsSearch] = useState("");
  const [traitSearch, setTraitSearch] = useState("");

  const activePsById = new Map(playStyles.map((ps) => [ps.id, ps]));
  const activeTraitIds = new Set(traits.map((t) => t.id));

  function cyclePlayStyle(option: AdminPlayStyleOption) {
    const current = activePsById.get(option.id);
    if (!current) {
      onChangePlayStyles(
        sortPlayStylesByLevelDesc([
          ...playStyles,
          {
            id: option.id,
            key: option.key,
            name: option.name,
            description: option.description,
            level: 1,
          },
        ]),
      );
      return;
    }
    const lvl = current.level ?? 1;
    if (lvl < 2) {
      onChangePlayStyles(
        sortPlayStylesByLevelDesc(
          playStyles.map((ps) =>
            ps.id === option.id ? { ...ps, level: 2 } : ps,
          ),
        ),
      );
      return;
    }
    onChangePlayStyles(playStyles.filter((ps) => ps.id !== option.id));
  }

  function setPlayStyleLevel(id: string, level: 1 | 2 | 3) {
    onChangePlayStyles(
      sortPlayStylesByLevelDesc(
        playStyles.map((ps) => (ps.id === id ? { ...ps, level } : ps)),
      ),
    );
  }

  function removePlayStyle(id: string) {
    onChangePlayStyles(playStyles.filter((ps) => ps.id !== id));
  }

  function toggleTrait(option: AdminTraitOption) {
    if (activeTraitIds.has(option.id)) {
      onChangeTraits(traits.filter((t) => t.id !== option.id));
    } else {
      onChangeTraits([
        ...traits,
        { id: option.id, key: option.key, name: option.name },
      ]);
    }
  }

  const psNeedle = psSearch.trim().toLowerCase();
  const filteredPlayStyles = psNeedle
    ? availablePlayStyles.filter(
        (o) =>
          playStyleVi(o).toLowerCase().includes(psNeedle) ||
          o.name.toLowerCase().includes(psNeedle) ||
          (o.key ?? "").toLowerCase().includes(psNeedle),
      )
    : availablePlayStyles;

  const traitNeedle = traitSearch.trim().toLowerCase();
  const filteredTraits = traitNeedle
    ? availableTraits.filter(
        (o) =>
          traitVi(o).toLowerCase().includes(traitNeedle) ||
          o.name.toLowerCase().includes(traitNeedle) ||
          (o.key ?? "").toLowerCase().includes(traitNeedle),
      )
    : availableTraits;

  const safePlayerId = playerId || "0";

  return (
    <div className="flex flex-col gap-5">
      {/* Phong cách chơi (PlayStyles) */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              Phong cách chơi ({playStyles.length})
            </h3>
            <p className="text-muted-foreground text-xs">
              Bấm ô bên dưới để xoay nhanh: Tắt → Cấp 1 (Bạc) → Cấp 2 (Vàng) → Tắt.
            </p>
          </div>
          <Input
            value={psSearch}
            onChange={(e) => setPsSearch(e.target.value)}
            placeholder="Tìm phong cách chơi..."
            className="h-8 w-48 text-xs"
          />
        </div>

        {/* Active PlayStyles */}
        {playStyles.length > 0 && (
          <div className="bg-muted/40 flex flex-wrap gap-2 rounded-lg border p-2.5">
            {sortPlayStylesByLevelDesc(playStyles).map((ps) => {
              const lvl = ps.level === 3 ? 3 : (ps.level ?? 1) >= 2 ? 2 : 1;
              const iconLevel = lvl >= 2 ? 2 : 1;
              const kind = playStyleImageKind(ps.id, iconLevel);
              const labelVi = playStyleVi(ps);
              return (
                <div
                  key={ps.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                    lvl === 3
                      ? "border-purple-500/60 bg-purple-500/10"
                      : lvl === 2
                        ? "border-amber-500/60 bg-amber-500/10"
                        : "border-slate-400/50 bg-background",
                  )}
                >
                  {kind && (
                    <PlayerImage
                      id={safePlayerId}
                      kind={kind}
                      alt={labelVi}
                      width={22}
                      height={22}
                      hideOnError
                    />
                  )}
                  <span className="font-medium">{labelVi}</span>
                  <div className="flex overflow-hidden rounded border text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPlayStyleLevel(ps.id, 1)}
                      className={cn(
                        "px-1.5 py-0.5 transition-colors",
                        lvl === 1
                          ? "bg-slate-600 font-semibold text-white"
                          : "hover:bg-muted",
                      )}
                    >
                      Bạc
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayStyleLevel(ps.id, 2)}
                      className={cn(
                        "px-1.5 py-0.5 transition-colors",
                        lvl === 2
                          ? "bg-amber-500 font-semibold text-black"
                          : "hover:bg-muted",
                      )}
                    >
                      Vàng
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayStyleLevel(ps.id, 3)}
                      className={cn(
                        "px-1.5 py-0.5 transition-colors",
                        lvl === 3
                          ? "bg-purple-600 font-semibold text-white"
                          : "hover:bg-muted",
                      )}
                    >
                      Tím
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePlayStyle(ps.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Bỏ ${labelVi}`}
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* All available PlayStyles */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {filteredPlayStyles.map((option) => {
            const active = activePsById.get(option.id);
            const lvl = active
              ? active.level === 3
                ? 3
                : (active.level ?? 1) >= 2
                  ? 2
                  : 1
              : undefined;
            const iconKind = playStyleImageKind(
              option.id,
              lvl && lvl >= 2 ? 2 : 1,
            );
            const labelVi = playStyleVi(option);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => cyclePlayStyle(option)}
                title={`${labelVi} (${option.name})`}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors",
                  lvl === 3
                    ? "border-purple-500 bg-purple-500/15 font-medium"
                    : lvl === 2
                      ? "border-amber-500 bg-amber-500/15 font-medium"
                      : lvl === 1
                        ? "border-primary bg-primary/10 font-medium"
                        : "hover:bg-muted/60 opacity-80 hover:opacity-100",
                )}
              >
                {iconKind && (
                  <PlayerImage
                    id={safePlayerId}
                    kind={iconKind}
                    alt={labelVi}
                    width={20}
                    height={20}
                    hideOnError
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{labelVi}</span>
                {lvl !== undefined && (
                  <Badge
                    variant={lvl >= 2 ? "default" : "secondary"}
                    className={cn(
                      "h-4 px-1 text-[10px]",
                      lvl === 2 && "bg-amber-500 text-black hover:bg-amber-500",
                      lvl === 3 && "bg-purple-600 text-white hover:bg-purple-600",
                    )}
                  >
                    {lvl === 3 ? "Tím" : lvl === 2 ? "Vàng" : "Bạc"}
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chỉ số ẩn (Traits) */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              Chỉ số ẩn ({traits.length})
            </h3>
            <p className="text-muted-foreground text-xs">
              Bấm để bật hoặc tắt từng chỉ số ẩn.
            </p>
          </div>
          <Input
            value={traitSearch}
            onChange={(e) => setTraitSearch(e.target.value)}
            placeholder="Tìm chỉ số ẩn..."
            className="h-8 w-48 text-xs"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {filteredTraits.map((option) => {
            const active = activeTraitIds.has(option.id);
            const iconKind = traitImageKind(option.id);
            const labelVi = traitVi(option);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => toggleTrait(option)}
                title={`${labelVi} (${option.name})`}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors",
                  active
                    ? "border-primary bg-primary/10 font-medium"
                    : "hover:bg-muted/60 opacity-80 hover:opacity-100",
                )}
              >
                {iconKind && (
                  <PlayerImage
                    id={safePlayerId}
                    kind={iconKind}
                    alt={labelVi}
                    width={18}
                    height={18}
                    hideOnError
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{labelVi}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
