import type { StatsTier } from "@/domains/statistics/tier";

/** 화면에 보이는 승률(소수 한 자리 %)을 0.1%p 단위의 정수로. */
const shownTenths = (rate: number) => Math.round(rate * 1000);

/**
 * 이벤트 승률과 전체 승률의 차이(%p). 전체 승률이 없으면 null.
 * 보이는 두 승률끼리 뺀다: 반올림 전 값으로 빼면 '60.2% · 전체 58.0%' 옆에 +2.1 이 서는 행이 생긴다.
 */
export function diffPercentPoint(eventRate: number, overallRate: number | null): number | null {
  if (overallRate === null) return null;
  return (shownTenths(eventRate) - shownTenths(overallRate)) / 10;
}

/** 티어가 없는(표본 부족) 행을 뺀다. */
export function withTier<T extends { tier: StatsTier | null }>(rows: T[]): T[] {
  return rows.filter((row) => row.tier !== null);
}
