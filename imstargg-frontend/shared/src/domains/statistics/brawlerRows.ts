import type { BrawlerRole } from "@/domains/brawler/dto";
import { filterBrawlers } from "@/domains/brawler/filters";
import type { Brawler } from "@/domains/brawler/model";
import { compareBanRate } from "@/domains/statistics/banRate";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { compareBrawlerTier } from "@/domains/statistics/sort";
import type { StatsTier } from "@/domains/statistics/tier";
import type { TableSort } from "@/lib/sort";

/** 표 한 줄: 티어 있는 1인 통계 × 브롤러 기준정보. 정렬 · 거르기는 이 값으로 한다. */
export interface BrawlerStatsRow {
  brawler: Brawler;
  tier: StatsTier;
  tierScore: number;
  winRate: number;
  pickRate: number;
  starPlayerRate: number;
  battleCount: number;
  /** 경쟁전 밴률(0~1). 트로피 구간 · 밴 전투가 없는 범위는 null. */
  banRate: number | null;
}

/** 티어가 없는 줄(표본 부족)과 브롤러가 빠진 줄은 null. */
function toStatsRow(item: BrawlerResultStatsItem): BrawlerStatsRow | null {
  if (item.tier === null || item.brawler === null) return null;
  return {
    brawler: item.brawler,
    tier: item.tier,
    tierScore: item.tierScore,
    winRate: item.winRate,
    pickRate: item.pickRate,
    starPlayerRate: item.starPlayerRate,
    battleCount: item.battleCount,
    banRate: item.banRate,
  };
}

/**
 * 1인 통계를 응답 순서대로 브롤러에 잇는다. 티어가 없는 행(표본 부족, 기준값은 서버에만 있다)과 브롤러가 빠진 행은 뺀다.
 * 브롤러는 목록(기준정보)의 값을 쓰고, 목록에 아직 없으면 통계에 실린 값을 쓴다.
 */
export function joinBrawlerRows(brawlers: readonly Brawler[], items: readonly BrawlerResultStatsItem[]): BrawlerStatsRow[] {
  const byId = new Map(brawlers.map((b) => [b.id, b]));
  const rows: BrawlerStatsRow[] = [];
  for (const item of items) {
    const row = toStatsRow(item);
    if (row !== null) rows.push({ ...row, brawler: byId.get(row.brawler.id) ?? row.brawler });
  }
  return rows;
}

/** 이 브롤러의 줄. 줄이 없거나 티어가 없으면(표본 부족, 기준값은 서버에만 둔다) null. */
export function findBrawlerRow(items: readonly BrawlerResultStatsItem[], brawlerId: number): BrawlerStatsRow | null {
  const item = items.find((i) => i.brawler?.id === brawlerId);
  return item ? toStatsRow(item) : null;
}

export interface BrawlerRowFilter {
  /** null 이면 전체 역할. */
  role: BrawlerRole | null;
  /** 이름 일부. 앞뒤 공백은 무시한다. */
  query: string;
}

export function filterBrawlerRows(rows: readonly BrawlerStatsRow[], filter: BrawlerRowFilter): BrawlerStatsRow[] {
  if (filter.role === null && filter.query.trim() === "") return [...rows];
  const keep = new Set(
    filterBrawlers(
      rows.map((r) => r.brawler),
      { role: filter.role ?? undefined, search: filter.query },
    ).map((b) => b.id),
  );
  return rows.filter((r) => keep.has(r.brawler.id));
}

export type BrawlerSortKey = "tier" | "winRate" | "pickRate" | "banRate" | "starPlayerRate" | "battleCount";

/** 처음 정렬: 티어 내림차순(보드의 티어 열 `aria-sort="descending"`). */
export const DEFAULT_BRAWLER_SORT: TableSort<BrawlerSortKey> = { key: "tier", order: "descending" };

/** 정렬한 새 배열. 같은 값끼리는 받은 순서(응답 순서)를 지킨다. */
export function sortBrawlerRows(rows: readonly BrawlerStatsRow[], sort: TableSort<BrawlerSortKey>): BrawlerStatsRow[] {
  const sign = sort.order === "descending" ? -1 : 1;
  const compare = (a: BrawlerStatsRow, b: BrawlerStatsRow): number => {
    switch (sort.key) {
      case "tier":
        return compareBrawlerTier(a, b, sign);
      case "winRate":
        return (a.winRate - b.winRate) * sign;
      case "pickRate":
        return (a.pickRate - b.pickRate) * sign;
      case "banRate":
        return compareBanRate(a.banRate, b.banRate, sign);
      case "starPlayerRate":
        return (a.starPlayerRate - b.starPlayerRate) * sign;
      case "battleCount":
        return (a.battleCount - b.battleCount) * sign;
    }
  };
  return [...rows].sort(compare);
}

/**
 * 보이는 정렬. 밴률로 정렬한 채 밴률 열이 사라지면(트로피 구간) 기본 정렬로 보인다. 고른 값은 화면 상태에 남겨 두어
 * 열이 돌아오면 밴률 정렬로 돌아간다(설계 결정 4).
 */
export function visibleBrawlerSort(sort: TableSort<BrawlerSortKey>, showBan: boolean): TableSort<BrawlerSortKey> {
  return !showBan && sort.key === "banRate" ? DEFAULT_BRAWLER_SORT : sort;
}

/** 티어 상위 한 칸. */
export interface TopBrawler {
  brawler: Brawler;
  tier: StatsTier;
  winRate: number;
}

/** 티어 순서의 앞 `count` 명: 브롤러 목록을 처음 열었을 때의 앞 줄과 같다. 티어가 없는 줄(표본 부족)과 브롤러가 빠진 줄은 뺀다. */
export function topBrawlers(brawlers: readonly Brawler[], items: readonly BrawlerResultStatsItem[], count: number): TopBrawler[] {
  return sortBrawlerRows(joinBrawlerRows(brawlers, items), DEFAULT_BRAWLER_SORT)
    .slice(0, count)
    .map(({ brawler, tier, winRate }) => ({ brawler, tier, winRate }));
}
