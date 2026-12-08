import type { StatsTier } from "@/domains/statistics/tier";

/**
 * 이벤트 승률과 전체 승률의 차이(%p). 소수 한 자리로 반올림하고, 전체 승률이 없으면 null.
 * 반올림해 0 이 되는 작은 음수 차는 -0 이 되어 부호를 붙이는 곳에 '−0.0' 으로 보이므로 0 으로 바꾼다.
 */
export function diffPercentPoint(eventRate: number, overallRate: number | null): number | null {
  if (overallRate === null) return null;
  const diff = Math.round((eventRate - overallRate) * 1000) / 10;
  return diff === 0 ? 0 : diff;
}

/** 등급이 없는(표본 부족) 행을 뺀다. */
export function withoutUngraded<T extends { tier: StatsTier | null }>(rows: T[]): T[] {
  return rows.filter((row) => row.tier !== null);
}
