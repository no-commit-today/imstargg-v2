import { isRecentPatchDate, type StatsPatch } from "@/domains/statistics/patch";
import type { StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";

/** 고른 구간과 패치를 실은 이벤트 상세의 주소. 싣지 않으면 신화+ 의 승률을 눌렀는데 트로피 1,000+ 의 다른 승률이 나온다. */
export function eventHref(eventId: number, { tierRange, patchDate }: StatsFilter, patches: StatsPatch[]): string {
  const query = buildQuery({
    tier: tierRange === DEFAULT_TIER_RANGE ? null : tierRange,
    patch: isRecentPatchDate(patches, patchDate) ? null : patchDate,
  });
  return `${routes.event(eventId)}${query}`;
}
