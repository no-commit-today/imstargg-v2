import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import {
  playerSeasonRoleStats,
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
import { toPlayerBrawlerRoleStatsItem, toPlayerBrawlerStatsItem } from "@/domains/statistics/player";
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
  playerSeasonStats: (tag: string, type: PlayerSeasonType, season: number | null) =>
    queryOptions({
      queryKey: queryKeys.player.seasonStats(tag, type, season?.toString() ?? ""),
      queryFn: ({ signal }) => playerSeasonStats(tag, type, season!, { signal }),
      select: (dto) => dto.items.map(toPlayerBrawlerStatsItem).sort((a, b) => b.winRate - a.winRate),
      enabled: season !== null,
    }),
  // 옛 화면용 역할별 통계. 키 `player.seasonRoleStats` 와 함께 새 화면 태스크(20)가 정리한다.
  playerSeasonRoleStats: (tag: string, type: PlayerSeasonType, season: number | null) =>
    queryOptions({
      queryKey: queryKeys.player.seasonRoleStats(tag, type, season?.toString() ?? ""),
      queryFn: ({ signal }) => playerSeasonRoleStats(tag, type, season!, { signal }),
      select: (dto) => dto.items.map(toPlayerBrawlerRoleStatsItem),
      enabled: season !== null,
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

/** 옛 화면의 전투 종류. RANKED → trophy, SOLO_RANKED → ranked. */
export type PlayerStatsBattleType = "RANKED" | "SOLO_RANKED";

export interface PlayerSeasonStatsParams {
  tag: string;
  battleType: PlayerStatsBattleType;
  brawlPassSeasonNumber: number | null;
  rankedSeasonId: number | null;
}

function resolveSeason({ battleType, brawlPassSeasonNumber, rankedSeasonId }: PlayerSeasonStatsParams) {
  return battleType === "RANKED"
    ? { type: "trophy" as const, season: brawlPassSeasonNumber }
    : { type: "ranked" as const, season: rankedSeasonId };
}

export function usePlayerBrawlerStatistics(params: PlayerSeasonStatsParams) {
  const { type, season } = resolveSeason(params);
  return useQuery(statisticsQueries.playerSeasonStats(params.tag, type, season));
}

export function usePlayerBrawlerRoleStatistics(params: PlayerSeasonStatsParams) {
  const { type, season } = resolveSeason(params);
  return useQuery(statisticsQueries.playerSeasonRoleStats(params.tag, type, season));
}
