"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { statisticsApi } from "@/api/endpoints/statistics";
import { QUERY_STALE_TIME } from "@/config/cache";
import {
  toBrawlerRankStats,
  toBrawlerResultStatistics,
} from "@/domain/statistics/mappers";
import type {
  BrawlerRankStats,
  BrawlerResultStatistics,
} from "@/domain/statistics/types";
import type { StatsPatch } from "@/domain/statistics/patch";
import { queryKeys } from "@/hooks/queries/queryKeys";
import { isDefaultStatsFilter, type StatsFilter } from "./useBrawlerStats";

export function useEventResultStats(
  eventId: number,
  filter: StatsFilter,
  patches: StatsPatch[],
  initial?: BrawlerResultStatistics,
  enabled = true,
) {
  const params = { eventId, tierRange: filter.tier, patchDate: filter.patchDate };
  return useQuery({
    queryKey: queryKeys.statistics.brawlerResult(params),
    queryFn: ({ signal }) =>
      statisticsApi.brawlerResult(params, { signal }).then(toBrawlerResultStatistics),
    initialData: isDefaultStatsFilter(filter, patches) ? initial : undefined,
    enabled,
    staleTime: QUERY_STALE_TIME.SHORT,
    placeholderData: keepPreviousData,
  });
}

export function useEventRankStats(
  eventId: number,
  filter: StatsFilter,
  patches: StatsPatch[],
  initial?: BrawlerRankStats[],
  enabled = true,
) {
  const params = { eventId, tierRange: filter.tier, patchDate: filter.patchDate };
  return useQuery({
    queryKey: queryKeys.statistics.brawlerRank(params),
    queryFn: ({ signal }) =>
      statisticsApi
        .brawlerRank(params, { signal })
        .then((r) => r.content.map(toBrawlerRankStats)),
    initialData: isDefaultStatsFilter(filter, patches) ? initial : undefined,
    enabled,
    staleTime: QUERY_STALE_TIME.SHORT,
    placeholderData: keepPreviousData,
  });
}
