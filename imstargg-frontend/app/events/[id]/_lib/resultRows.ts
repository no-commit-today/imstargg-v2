import type { Brawler } from "@/domains/brawler/model";
import { compareBanRate } from "@/domains/statistics/banRate";
import { diffPercentPoint } from "@/domains/statistics/compare";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { compareBrawlerTier } from "@/domains/statistics/sort";
import type { StatsTier } from "@/domains/statistics/tier";
import type { TableSort } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";
import { brawlerCell, type BrawlerCellView } from "./brawlerCell";

/** 결과형 표 한 줄: 티어 있는 이벤트 1인 통계 × 같은 조건 모든 이벤트의 승률. */
export interface ResultStatRow {
  brawler: Brawler;
  tier: StatsTier;
  tierScore: number;
  winRate: number;
  pickRate: number;
  battleCount: number;
  /** 같은 조건 모든 이벤트의 이 브롤러 승률. 전체 통계에 없으면 null. */
  overallWinRate: number | null;
  /** 이벤트 승률 − 전체 승률(%p, 소수 한 자리). 전체 승률이 없으면 null. */
  diff: number | null;
  /** 이 이벤트의 경쟁전 밴률(0~1). 트로피 구간 · 밴 전투가 없는 범위는 null. 모든 이벤트 통계의 값은 쓰지 않는다. */
  banRate: number | null;
}

/**
 * 이벤트 1인 통계를 응답 순서대로 전체 승률에 잇는다. 티어가 없는 행(표본 부족, 기준값은 서버에만 있다)과
 * 브롤러가 빠진 행은 뺀다. 전체 쪽은 티어가 없어도 승률은 있으니 잇는다.
 */
export function joinResultRows(
  eventItems: readonly BrawlerResultStatsItem[],
  overallItems: readonly BrawlerResultStatsItem[],
): ResultStatRow[] {
  const overall = new Map<number, number>();
  for (const item of overallItems) if (item.brawler) overall.set(item.brawler.id, item.winRate);
  const rows: ResultStatRow[] = [];
  for (const item of eventItems) {
    if (item.tier === null || item.brawler === null) continue;
    const overallWinRate = overall.get(item.brawler.id) ?? null;
    rows.push({
      brawler: item.brawler,
      tier: item.tier,
      tierScore: item.tierScore,
      winRate: item.winRate,
      pickRate: item.pickRate,
      battleCount: item.battleCount,
      overallWinRate,
      diff: diffPercentPoint(item.winRate, overallWinRate),
      banRate: item.banRate,
    });
  }
  return rows;
}

export type ResultSortKey = "tier" | "winRate" | "pickRate" | "banRate" | "diff" | "battleCount";

/** 처음 정렬: 티어 내림차순(보드의 티어 열 `aria-sort="descending"`, 티어 안은 티어 점수순). */
export const DEFAULT_RESULT_SORT: TableSort<ResultSortKey> = { key: "tier", order: "descending" };

/** 정렬한 새 배열. 같은 값끼리는 받은 순서를 지키고, 전체 대비가 없는 행은 방향과 상관없이 끝에 둔다. */
export function sortResultRows(rows: readonly ResultStatRow[], sort: TableSort<ResultSortKey>): ResultStatRow[] {
  const sign = sort.order === "descending" ? -1 : 1;
  const compare = (a: ResultStatRow, b: ResultStatRow): number => {
    switch (sort.key) {
      case "tier":
        return compareBrawlerTier(a, b, sign);
      case "winRate":
        return (a.winRate - b.winRate) * sign;
      case "pickRate":
        return (a.pickRate - b.pickRate) * sign;
      case "banRate":
        return compareBanRate(a.banRate, b.banRate, sign);
      case "battleCount":
        return (a.battleCount - b.battleCount) * sign;
      case "diff":
        if (a.diff === null || b.diff === null) return (a.diff === null ? 1 : 0) - (b.diff === null ? 1 : 0);
        return (a.diff - b.diff) * sign;
    }
  };
  return [...rows].sort(compare);
}

/** 보이는 정렬: 밴률로 정렬한 채 밴률 열이 사라지면 기본 정렬로 보인다(브롤러 목록의 visibleBrawlerSort 와 같은 규칙). */
export function visibleResultSort(sort: TableSort<ResultSortKey>, showBan: boolean): TableSort<ResultSortKey> {
  return !showBan && sort.key === "banRate" ? DEFAULT_RESULT_SORT : sort;
}

/** 머리에 두는 브롤러 수. */
const HIGHEST_COUNT = 3;

/** 평소보다 승률이 높은 브롤러: 전체 대비가 오른(+0.1%p 이상) 행을 표의 '전체 대비' 내림차순 그대로 셋까지. */
export function highestDiffRows(rows: readonly ResultStatRow[]): ResultStatRow[] {
  return sortResultRows(rows, { key: "diff", order: "descending" })
    .filter((row) => row.diff !== null && row.diff > 0)
    .slice(0, HIGHEST_COUNT);
}

const MINUS = "−";

/** 전체 대비 글자: 부호를 늘 붙인다(빼기는 U+2212, Delta 와 같다). 0 은 "±0.0%p". */
export function formatPercentPoint(diff: number): string {
  const sign = diff > 0 ? "+" : diff < 0 ? MINUS : "±";
  return `${sign}${Math.abs(diff).toFixed(1)}%p`;
}

/** 표 한 줄에 쓰는 값. 백엔드에 없는 이벤트별 짝(함께하면 좋은 브롤러)은 두지 않는다. */
export interface ResultRowView extends BrawlerCellView {
  tier: StatsTier;
  winRate: string;
  pickRate: string;
  /** "+4.0%p". 전체 승률이 없으면 null. */
  diff: string | null;
  /** "67.6%"(전체 대비 칸의 마우스 올림 글자 · 펼친 행). 없으면 null. */
  overallWinRate: string | null;
  battles: string;
  /** "63.6%". 값이 없으면 null. */
  banRate: string | null;
}

export function toResultRowView(row: ResultStatRow): ResultRowView {
  return {
    ...brawlerCell(row.brawler),
    tier: row.tier,
    winRate: formatPercent(row.winRate),
    pickRate: formatPercent(row.pickRate),
    diff: row.diff === null ? null : formatPercentPoint(row.diff),
    overallWinRate: row.overallWinRate === null ? null : formatPercent(row.overallWinRate),
    battles: formatNumber(row.battleCount),
    banRate: row.banRate === null ? null : formatPercent(row.banRate),
  };
}
