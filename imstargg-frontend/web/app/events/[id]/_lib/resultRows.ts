import { formatPercentPoint } from "@/domains/statistics/compare";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import type { StatsTier } from "@/domains/statistics/tier";
import { formatNumber, formatPercent } from "@/lib/format";
import { brawlerCell, type BrawlerCellView } from "./brawlerCell";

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

export function toResultRowView(row: ResultStatsRow): ResultRowView {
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
