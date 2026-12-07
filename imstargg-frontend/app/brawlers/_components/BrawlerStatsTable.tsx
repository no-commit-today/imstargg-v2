"use client";

import { useMemo, useState } from "react";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import type { SortOrder } from "@/domains/statistics/sort";
import { compareBrawlerTier, toggleSortOrder } from "@/domains/statistics/sort";
import { SortableHeader } from "@app/_components/statistics/SortableHeader";
import { UngradedTierDescription } from "@app/_components/statistics/UngradedTierDescription";
import { BrawlerStatsRow } from "./BrawlerStatsRow";
import { BrawlerListHeader } from "./BrawlerListHeader";
import StarIcon from "@/components/primitives/StarIcon";

type Row = { brawler: Brawler; stats: BrawlerResultStatsItem | null };

type SortKey =
  | "name"
  | "tier"
  | "winRate"
  | "pickRate"
  | "starPlayerRate"
  | "battleCount";

type Props = {
  rows: Row[];
  totalBattleCount: number;
  initialSort?: SortKey;
  initialOrder?: SortOrder;
};

function compareRows(a: Row, b: Row, sort: SortKey, order: SortOrder): number {
  const sign = order === "DESC" ? -1 : 1;
  switch (sort) {
    case "name":
      return a.brawler.name.localeCompare(b.brawler.name, "ko") * sign;
    case "winRate":
      return ((a.stats?.winRate ?? 0) - (b.stats?.winRate ?? 0)) * sign;
    case "pickRate":
      return ((a.stats?.pickRate ?? 0) - (b.stats?.pickRate ?? 0)) * sign;
    case "starPlayerRate":
      return ((a.stats?.starPlayerRate ?? 0) - (b.stats?.starPlayerRate ?? 0)) * sign;
    case "battleCount":
      return ((a.stats?.battleCount ?? 0) - (b.stats?.battleCount ?? 0)) * sign;
    case "tier":
    default:
      return compareBrawlerTier(a.stats, b.stats, order);
  }
}

export function BrawlerStatsTable({
  rows,
  totalBattleCount,
  initialSort = "tier",
  initialOrder = "DESC",
}: Props) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>(initialSort);
  const [order, setOrder] = useState<SortOrder>(initialOrder);

  function onSort(column: SortKey) {
    if (column === sort) {
      setOrder(toggleSortOrder(order));
    } else {
      setSort(column);
      setOrder(column === "name" ? "ASC" : "DESC");
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.brawler.name.toLowerCase().includes(q));
  }, [rows, search]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => compareRows(a, b, sort, order)),
    [filtered, sort, order],
  );

  return (
    <div className="data-table">
      <BrawlerListHeader
        search={search}
        onSearchChange={setSearch}
        totalBattleCount={totalBattleCount}
      />
      <div className="data-table-head grid grid-cols-[26px_minmax(0,1fr)_36px_42px_42px_42px_52px] items-center gap-1 sm:grid-cols-[48px_minmax(0,1fr)_56px_72px_72px_72px_96px] sm:gap-2">
        <span>순위</span>
        <SortableHeader column="name" label="브롤러" currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="tier" label="티어" currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="winRate" label="승률" currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="pickRate" label="픽률" currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="starPlayerRate" label={<StarIcon />} title="스타플레이어 비율" currentSort={sort} currentOrder={order} onSort={onSort} />
        <SortableHeader column="battleCount" label="전투수" currentSort={sort} currentOrder={order} onSort={onSort} />
      </div>
      {sorted.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-[#5C6271]">
          해당 조건에 데이터가 없습니다.
        </div>
      ) : (
        sorted.map((r, i) => (
          <BrawlerStatsRow key={r.brawler.id} rank={i + 1} brawler={r.brawler} stats={r.stats} />
        ))
      )}
      {sorted.some((r) => !r.stats?.tier) && <UngradedTierDescription />}
    </div>
  );
}
