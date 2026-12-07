"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import type { TrioResultStatsItem } from "@/domains/statistics/model";
import {
  COMBO_SORT_LABELS,
  type ComboStatsSortBy,
  type SortOrder,
  initialComboSortOrder,
  sortComboStats,
  toggleSortOrder,
  withRank,
} from "@/domains/statistics/sort";
import { BrawlerAvatar } from "@/components/primitives/BrawlerAvatar";
import { SortableHeader } from "@app/_components/statistics/SortableHeader";
import {
  CountCell,
  PercentCell,
} from "@app/_components/statistics/StatsNumberCell";

type Props = {
  items: TrioResultStatsItem[];
  initialSort?: ComboStatsSortBy;
  initialOrder?: SortOrder;
};

function trioRail(winRate: number): "win" | "neutral" | "loss" {
  if (winRate >= 0.55) return "win";
  if (winRate >= 0.5)  return "neutral";
  return "loss";
}

export function TrioStatsTable({
  items,
  initialSort = "RANK",
  initialOrder = "ASC",
}: Props) {
  const [sort, setSort] = useState<ComboStatsSortBy>(initialSort);
  const [order, setOrder] = useState<SortOrder>(initialOrder);

  function onSort(column: ComboStatsSortBy) {
    if (column === sort) {
      setOrder(toggleSortOrder(order));
    } else {
      setSort(column);
      setOrder(initialComboSortOrder(column));
    }
  }

  const sorted = useMemo(
    () => sortComboStats(withRank(items.filter((it) => it.pairBrawlers.length === 2)), sort, order),
    [items, sort, order],
  );

  return (
    <div className="data-table">
      <div className="data-table-toolbar">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Users size={16} aria-hidden className="text-[#2BD576]" />
          3인 조합
        </h3>
        <span className="text-[11px] text-[#5C6271]">함께 픽됐을 때의 승률 · 전투 30회 이상 조합만 보입니다</span>
      </div>
      <div className="data-table-head grid grid-cols-[40px_minmax(0,1fr)_44px_52px_52px] items-center gap-1 sm:grid-cols-[48px_minmax(0,1fr)_72px_88px_96px] sm:gap-2">
        <SortableHeader column="RANK" label={COMBO_SORT_LABELS.RANK} currentSort={sort} currentOrder={order} onSort={onSort} />
        <span>조합 브롤러</span>
        <SortableHeader column="PICK_RATE" label={COMBO_SORT_LABELS.PICK_RATE} currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="WIN_RATE" label={COMBO_SORT_LABELS.WIN_RATE} currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="BATTLE_COUNT" label={COMBO_SORT_LABELS.BATTLE_COUNT} currentSort={sort} currentOrder={order} onSort={onSort} />
      </div>
      {sorted.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-[#5C6271]">데이터가 부족합니다.</div>
      ) : (
        sorted.map((it, i) =>
          it.pairBrawlers.length === 2 ? (
            <div
              key={`${it.pairBrawlers.map((b) => b.id).join("-")}-${i}`}
              data-rail={trioRail(it.winRate)}
              className="data-row grid grid-cols-[40px_minmax(0,1fr)_44px_52px_52px] items-center gap-1 text-[13px] sm:grid-cols-[48px_minmax(0,1fr)_72px_88px_96px] sm:gap-2 sm:text-sm"
            >
              <span className="font-bold text-[#5C6271] tabular-nums">{it.rank}</span>
              <div className="flex min-w-0 items-center gap-1 overflow-hidden sm:gap-2">
                {it.pairBrawlers.map((b) => (
                  <Link
                    key={b.id}
                    href={`/brawlers/${b.id}`}
                    aria-label={b.name}
                    className="shrink-0"
                  >
                    <BrawlerAvatar
                      name={b.name}
                      imageUrl={b.portraitImageUrl}
                      rarity={b.rarity}
                      size={32}
                    />
                  </Link>
                ))}
              </div>
              {/* 3인 픽률은 0.001~0.02% 수준이라 소수 셋째 자리까지 보인다 */}
              <PercentCell value={it.pickRate} fractionDigits={3} />
              <PercentCell value={it.winRate} />
              <CountCell value={it.battleCount} />
            </div>
          ) : null,
        )
      )}
    </div>
  );
}
