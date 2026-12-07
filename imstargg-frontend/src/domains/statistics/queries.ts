import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import {
  playerSeasonStats,
  statisticsApi,
  type BrawlerResultParams,
  type EnemyResultParams,
  type ItemOwnershipParams,
  type PairResultParams,
  type PlayerSeasonType,
  type TrioResultParams,
} from "@/domains/statistics/api";
import {
  toBrawlerRankStats,
  toBrawlerResultStatistics,
  toEnemyResultStatsItem,
  toItemOwnership,
  toPairResultStatsItem,
  toTrioResultStatsItem,
  type BrawlerRankStats,
  type BrawlerResultStatistics,
  type EnemyResultStatsItem,
  type ItemOwnership,
  type PairResultStatsItem,
  type TrioResultStatsItem,
} from "@/domains/statistics/model";
import { isRecentPatchDate, toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { toPlayerSeasonStats } from "@/domains/statistics/player";
import {
  DEFAULT_TIER_RANGE,
  DEFAULT_TROPHY_RANGE,
  type BrawlerTrophyRange,
  type StatsTierRange,
} from "@/domains/statistics/ranges";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export interface StatsFilter {
  tier: StatsTierRange;
  patchDate: string;
}

/** 서버가 미리 받아 둔 통계와 같은 필터인가: 기본 티어이고 목록의 첫 패치다. */
export function isDefaultStatsFilter(filter: StatsFilter, patches: StatsPatch[]): boolean {
  return filter.tier === DEFAULT_TIER_RANGE && isRecentPatchDate(patches, filter.patchDate);
}

export const statisticsQueries = {
  patches: () =>
    queryOptions({
      queryKey: queryKeys.statistics.patches(),
      queryFn: ({ signal }) => statisticsApi.patches({ signal }).then((r) => r.content.map(toStatsPatch)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  /** 1인 통계. eventId 가 null 이면 전체 이벤트(키 · 요청에 eventId 를 넣지 않는다). */
  brawlerResult: (eventId: number | null, filter: StatsFilter) => {
    const params: BrawlerResultParams =
      eventId === null
        ? { tierRange: filter.tier, patchDate: filter.patchDate }
        : { eventId, tierRange: filter.tier, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.brawlerResult(params),
      queryFn: ({ signal }) => statisticsApi.brawlerResult(params, { signal }).then(toBrawlerResultStatistics),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  brawlerRank: (eventId: number, filter: StatsFilter) => {
    const params = { eventId, tierRange: filter.tier, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.brawlerRank(params),
      queryFn: ({ signal }) =>
        statisticsApi.brawlerRank(params, { signal }).then((r) => r.content.map(toBrawlerRankStats)),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  pairResult: (brawlerId: number, filter: StatsFilter) => {
    const params: PairResultParams = { brawlerId, tierRange: filter.tier, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.pairResult(params),
      queryFn: ({ signal }) =>
        statisticsApi.pairResult(params, { signal }).then((r) => r.content.map(toPairResultStatsItem)),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  trioResult: (brawlerId: number, filter: StatsFilter) => {
    const params: TrioResultParams = { brawlerId, tierRange: filter.tier, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.trioResult(params),
      queryFn: ({ signal }) =>
        statisticsApi.trioResult(params, { signal }).then((r) => r.content.map(toTrioResultStatsItem)),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  enemyResult: (brawlerId: number, filter: StatsFilter) => {
    const params: EnemyResultParams = { brawlerId, tierRange: filter.tier, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.enemyResult(params),
      queryFn: ({ signal }) =>
        statisticsApi.enemyResult(params, { signal }).then((r) => r.content.map(toEnemyResultStatsItem)),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  itemOwnership: (brawlerId: number, trophy: BrawlerTrophyRange) => {
    const params: ItemOwnershipParams = { brawlerId, trophyRange: trophy };
    return queryOptions({
      queryKey: queryKeys.statistics.itemOwnership(params),
      queryFn: ({ signal }) => statisticsApi.itemOwnership(params, { signal }).then(toItemOwnership),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
  /**
   * 플레이어의 시즌 브롤러 통계(트로피전 = 브롤 패스 시즌 번호, 경쟁전 = 경쟁전 시즌 id). 캐시에는 모델을 둔다:
   * 서버가 받은 기본 조건(트로피전 · 최신 시즌) 값을 같은 키 · 같은 모양으로 initialData 에 넘긴다. 시즌이 없으면 부르지 않는다.
   */
  playerSeasonStats: (tag: string, type: PlayerSeasonType, season: number | null) =>
    queryOptions({
      queryKey: queryKeys.player.seasonStats(tag, type, season?.toString() ?? ""),
      queryFn: ({ signal }) => playerSeasonStats(tag, type, season!, { signal }).then(toPlayerSeasonStats),
      enabled: season !== null,
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
};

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
  const useInitial = isDefaultStatsFilter(filter, patches) ? initial : undefined;
  const common = { placeholderData: keepPreviousData } as const;
  const pair = useQuery({
    ...statisticsQueries.pairResult(brawlerId, filter),
    initialData: useInitial?.pair,
    ...common,
  });
  const trio = useQuery({
    ...statisticsQueries.trioResult(brawlerId, filter),
    initialData: useInitial?.trio,
    ...common,
  });
  const enemy = useQuery({
    ...statisticsQueries.enemyResult(brawlerId, filter),
    initialData: useInitial?.enemy,
    ...common,
  });
  return { pair, trio, enemy };
}

export function useEventResultStats(
  eventId: number,
  filter: StatsFilter,
  patches: StatsPatch[],
  initial?: BrawlerResultStatistics,
  enabled = true,
) {
  return useQuery({
    ...statisticsQueries.brawlerResult(eventId, filter),
    initialData: isDefaultStatsFilter(filter, patches) ? initial : undefined,
    enabled,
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
  return useQuery({
    ...statisticsQueries.brawlerRank(eventId, filter),
    initialData: isDefaultStatsFilter(filter, patches) ? initial : undefined,
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useItemOwnership(brawlerId: number, trophy: BrawlerTrophyRange, initial?: ItemOwnership) {
  return useQuery({
    ...statisticsQueries.itemOwnership(brawlerId, trophy),
    initialData: trophy === DEFAULT_TROPHY_RANGE ? initial : undefined,
    placeholderData: keepPreviousData,
  });
}
