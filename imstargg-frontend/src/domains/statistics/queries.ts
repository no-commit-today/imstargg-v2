import { queryOptions } from "@tanstack/react-query";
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
} from "@/domains/statistics/model";
import { isRecentPatchDate, toStatsPatch, type StatsPatch } from "@/domains/statistics/patch";
import { toPlayerSeasonStats } from "@/domains/statistics/player";
import {
  DEFAULT_TIER_RANGE,
  type BrawlerTrophyRange,
  type StatsTierRange,
} from "@/domains/statistics/ranges";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export interface StatsFilter {
  tier: StatsTierRange;
  patchDate: string;
}

/**
 * 같은 통계 조건인가(값으로 비교: 렌더마다 새 객체라 `===` 로는 늘 다르다). 화면이 "보이는 데이터의 조건"을 요청 중인 조건과
 * 견줄 때 쓴다. `StatsFilter` 에 필드가 늘면 여기만 고친다(한 곳이라도 빠지면 보이는 조건이 낡는다).
 */
export function sameStatsFilter(a: StatsFilter, b: StatsFilter): boolean {
  return a.tier === b.tier && a.patchDate === b.patchDate;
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
