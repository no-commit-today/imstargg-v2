import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import type { TableSort } from "@/lib/sort";

/** 순위형 표 한 줄. 전투 하한(200)은 서버가 맡는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 4절 2). */
export interface RankStatsRow {
  brawler: Brawler;
  averageRank: number;
  /** 이 브롤러의 전투 수(응답의 브롤러별 totalBattleCount). 이벤트 전체 전투 수는 응답에 없다. */
  battleCount: number;
}

/** 받은 순서대로, 브롤러가 빠진 행은 뺀다. */
export function toRankRows(items: readonly BrawlerRankStats[]): RankStatsRow[] {
  const rows: RankStatsRow[] = [];
  for (const item of items) {
    if (item.brawler === null) continue;
    rows.push({ brawler: item.brawler, averageRank: item.averageRank, battleCount: item.totalBattleCount });
  }
  return rows;
}

export type RankSortKey = "averageRank" | "battleCount";

/** 처음 정렬: 평균 순위 오름차순(낮을수록 좋다, 보드 `aria-sort="ascending"`). */
export const DEFAULT_RANK_SORT: TableSort<RankSortKey> = { key: "averageRank", order: "ascending" };

/** 정렬한 새 배열. 같은 값끼리는 받은 순서를 지킨다. */
export function sortRankRows(rows: readonly RankStatsRow[], sort: TableSort<RankSortKey>): RankStatsRow[] {
  const sign = sort.order === "descending" ? -1 : 1;
  const value = (r: RankStatsRow) => (sort.key === "averageRank" ? r.averageRank : r.battleCount);
  return [...rows].sort((a, b) => (value(a) - value(b)) * sign);
}

/** "2.8위". */
export function formatAverageRank(rank: number): string {
  return `${rank.toFixed(1)}위`;
}
