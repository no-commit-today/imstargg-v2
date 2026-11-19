"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  BrawlPassSeasonResponse,
  RankedSeasonResponse,
} from "@/api/types";
import type { PlayerStatsBattleType } from "@/hooks/queries/usePlayerStatistics";

const TOGGLE_OPTIONS: { value: PlayerStatsBattleType; label: string }[] = [
  { value: "RANKED", label: "트로피전" },
  { value: "SOLO_RANKED", label: "경쟁전" },
];

interface Props {
  battleType: PlayerStatsBattleType;
  onBattleTypeChange: (v: PlayerStatsBattleType) => void;
  brawlPassSeasons: BrawlPassSeasonResponse[];
  rankedSeasons: RankedSeasonResponse[];
  brawlPassSeasonNumber: number | null;
  rankedSeasonId: number | null;
  onBrawlPassChange: (n: number) => void;
  onRankedSeasonChange: (id: number) => void;
}

export function PlayerStatisticsControls({
  battleType,
  onBattleTypeChange,
  brawlPassSeasons,
  rankedSeasons,
  brawlPassSeasonNumber,
  rankedSeasonId,
  onBrawlPassChange,
  onRankedSeasonChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="tablist"
        aria-label="전투 유형"
        className="inline-flex rounded-md border border-[#B4B9C7] bg-white p-1 shadow-[0_1px_2px_rgba(20,22,27,0.06)]"
      >
        {TOGGLE_OPTIONS.map((opt) => {
          const active = battleType === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onBattleTypeChange(opt.value)}
              className={
                active
                  ? "rounded px-3 py-1 text-sm font-bold bg-[#FFC60A] text-[#14161B] shadow-[0_1px_0_#E8A900] transition"
                  : "rounded px-3 py-1 text-sm font-bold text-[#5C6271] hover:bg-[#F6F7FA] hover:text-[#14161B] transition"
              }
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {battleType === "RANKED" ? (
        <Select
          value={brawlPassSeasonNumber?.toString() ?? ""}
          onValueChange={(v) => onBrawlPassChange(Number(v))}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="시즌 선택" />
          </SelectTrigger>
          <SelectContent>
            {[...brawlPassSeasons].reverse().map((s) => (
              <SelectItem key={s.number} value={s.number.toString()}>
                시즌 {s.number}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Select
          value={rankedSeasonId?.toString() ?? ""}
          onValueChange={(v) => onRankedSeasonChange(Number(v))}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="시즌 선택" />
          </SelectTrigger>
          <SelectContent>
            {[...rankedSeasons].reverse().map((s) => (
              <SelectItem key={s.id} value={s.id.toString()}>
                시즌 {s.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
