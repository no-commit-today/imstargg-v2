import type { StatsTier } from "@/domains/statistics/tier";

type BrawlerTierKey = { tier: StatsTier | null; tierScore: number };

/**
 * 등급 있는 행이 정렬 방향과 관계없이 먼저 오고, 같은 쪽끼리는 tierScore 에 sign(내림차순 -1 · 오름차순 1)을 곱해 줄 세운다.
 * null 은 등급 없음, 점수 0 이다.
 */
export function compareBrawlerTier(a: BrawlerTierKey | null, b: BrawlerTierKey | null, sign: 1 | -1): number {
  const aGraded = a?.tier != null;
  const bGraded = b?.tier != null;
  if (aGraded !== bGraded) return aGraded ? -1 : 1;
  return ((a?.tierScore ?? 0) - (b?.tierScore ?? 0)) * sign;
}
