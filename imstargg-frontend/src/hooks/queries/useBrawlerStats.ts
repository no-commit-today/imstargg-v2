"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { statisticsApi } from "@/api/endpoints/statistics";
import { QUERY_STALE_TIME } from "@/config/cache";
import { DEFAULT_TIER_RANGE, type StatsTierRange } from "@/domain/statistics/enums";
import { isRecentPatchDate, type StatsPatch } from "@/domain/statistics/patch";
import {
  toEnemyResultStatsItem,
  toPairResultStatsItem,
  toTrioResultStatsItem,
} from "@/domain/statistics/mappers";
import type {
  EnemyResultStatsItem,
  PairResultStatsItem,
  TrioResultStatsItem,
} from "@/domain/statistics/types";
import { queryKeys } from "@/hooks/queries/queryKeys";

export interface StatsFilter {
  tier: StatsTierRange;
  patchDate: string;
}

/** 서버가 미리 받아 둔 통계와 같은 필터인가: 기본 티어이고 목록의 첫 패치다. */
export function isDefaultStatsFilter(filter: StatsFilter, patches: StatsPatch[]): boolean {
  return filter.tier === DEFAULT_TIER_RANGE && isRecentPatchDate(patches, filter.patchDate);
}

export interface BrawlerStatsInitial {
  pair: PairResultStatsItem[];
  trio: TrioResultStatsItem[];
  enemy: EnemyResultStatsItem[];
}

export function useBrawlerStats(
  brawlerId: number,
  filter: StatsFilter,
  patches: StatsPatch[],
  initial?: BrawlerStatsInitial,
) {
  const params = { brawlerId, tierRange: filter.tier, patchDate: filter.patchDate };
  const useInitial = isDefaultStatsFilter(filter, patches) ? initial : undefined;
  const common = {
    staleTime: QUERY_STALE_TIME.SHORT,
    placeholderData: keepPreviousData,
  } as const;

  const pair = useQuery({
    queryKey: queryKeys.statistics.pairResult(params),
    queryFn: ({ signal }) =>
      statisticsApi.pairResult(params, { signal }).then((r) => r.content.map(toPairResultStatsItem)),
    initialData: useInitial?.pair,
    ...common,
  });
  const trio = useQuery({
    queryKey: queryKeys.statistics.trioResult(params),
    queryFn: ({ signal }) =>
      statisticsApi.trioResult(params, { signal }).then((r) => r.content.map(toTrioResultStatsItem)),
    initialData: useInitial?.trio,
    ...common,
  });
  const enemy = useQuery({
    queryKey: queryKeys.statistics.enemyResult(params),
    queryFn: ({ signal }) =>
      statisticsApi
        .enemyResult(params, { signal })
        .then((r) => r.content.map(toEnemyResultStatsItem)),
    initialData: useInitial?.enemy,
    ...common,
  });

  return { pair, trio, enemy };
}
