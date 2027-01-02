import { queryOptions, skipToken } from "@tanstack/react-query";
import {
  playerSeasonStats,
  statsApi,
  type BrawlerResultParams,
  type ItemOwnershipParams,
  type BrawlerCombinationParams,
  type PlayerSeasonType,
} from "@/domains/statistics/api";
import {
  toBrawlerRankStats,
  toBrawlerResultStats,
  toEnemyResultStatsItem,
  toEventResultStatsItem,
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

/** 통계 요청 조건(티어 구간 · 패치일). 주소에서 읽은 화면 필터 상태와는 다른 것이다. */
export interface StatsFilter {
  tierRange: StatsTierRange;
  patchDate: string;
}

/** 화면 필터 상태 → 요청 조건. 패치일이 없으면(패치 목록이 빔) 조건이 없다: 통계를 부르지 않는다. */
export function toStatsFilter(state: { tierRange: StatsTierRange; patchDate: string | null }): StatsFilter | null {
  return state.patchDate === null ? null : { tierRange: state.tierRange, patchDate: state.patchDate };
}

/**
 * 같은 통계 조건인가(값으로 비교: 렌더마다 새 객체라 `===` 로는 늘 다르다). 화면이 "보이는 데이터의 조건"을 요청 중인 조건과
 * 견줄 때 쓴다. `StatsFilter` 에 필드가 늘면 여기만 고친다(한 곳이라도 빠지면 보이는 조건이 낡는다).
 */
export function sameStatsFilter(a: StatsFilter | null, b: StatsFilter | null): boolean {
  if (a === null || b === null) return a === b;
  return a.tierRange === b.tierRange && a.patchDate === b.patchDate;
}

/** 서버가 미리 받아 둔 통계와 같은 필터인가: 기본 티어이고 목록의 첫 패치다. */
export function isDefaultStatsFilter(filter: StatsFilter | null, patches: StatsPatch[]): boolean {
  return filter !== null && filter.tierRange === DEFAULT_TIER_RANGE && isRecentPatchDate(patches, filter.patchDate);
}

export const statsQueries = {
  patches: () =>
    queryOptions({
      queryKey: queryKeys.statistics.patches(),
      queryFn: ({ signal }) => statsApi.patches({ signal }).then((r) => r.content.map(toStatsPatch)),
    }),
  /**
   * 1인 통계. eventId 가 null 이면 전체 이벤트(키 · 요청에 eventId 를 넣지 않는다).
   * 조건이 없으면(null) 부르지 않는다(skipToken: refetch 도 듣지 않으니 그때는 '다시 시도' 를 그리지 않는다).
   */
  brawlerResult: (eventId: number | null, filter: StatsFilter | null) => {
    const params: BrawlerResultParams | null =
      filter === null
        ? null
        : eventId === null
          ? { tierRange: filter.tierRange, patchDate: filter.patchDate }
          : { eventId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.brawlerResult(params ?? { eventId, skip: true }),
      queryFn:
        params === null
          ? skipToken
          : ({ signal }) => statsApi.brawlerResult(params, { signal }).then(toBrawlerResultStats),
    });
  },
  /** 이벤트의 순위형 통계. 조건이 없으면(null) 부르지 않는다(skipToken). */
  brawlerRank: (eventId: number, filter: StatsFilter | null) => {
    const params = filter === null ? null : { eventId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.brawlerRank(params ?? { eventId, skip: true }),
      queryFn:
        params === null
          ? skipToken
          : ({ signal }) => statsApi.brawlerRank(params, { signal }).then((r) => r.content.map(toBrawlerRankStats)),
    });
  },
  /** 한 브롤러의 이벤트별 승률(패치 범위의 이벤트 전부). */
  eventResult: (brawlerId: number, filter: StatsFilter) => {
    const params: BrawlerCombinationParams = { brawlerId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.eventResult(params),
      queryFn: ({ signal }) =>
        statsApi.eventResult(params, { signal }).then((r) => r.content.map(toEventResultStatsItem)),
    });
  },
  pairResult: (brawlerId: number, filter: StatsFilter) => {
    const params: BrawlerCombinationParams = { brawlerId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.pairResult(params),
      queryFn: ({ signal }) =>
        statsApi.pairResult(params, { signal }).then((r) => r.content.map(toPairResultStatsItem)),
    });
  },
  trioResult: (brawlerId: number, filter: StatsFilter) => {
    const params: BrawlerCombinationParams = { brawlerId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.trioResult(params),
      queryFn: ({ signal }) =>
        statsApi.trioResult(params, { signal }).then((r) => r.content.map(toTrioResultStatsItem)),
    });
  },
  enemyResult: (brawlerId: number, filter: StatsFilter) => {
    const params: BrawlerCombinationParams = { brawlerId, tierRange: filter.tierRange, patchDate: filter.patchDate };
    return queryOptions({
      queryKey: queryKeys.statistics.enemyResult(params),
      queryFn: ({ signal }) =>
        statsApi.enemyResult(params, { signal }).then((r) => r.content.map(toEnemyResultStatsItem)),
    });
  },
  itemOwnership: (brawlerId: number, trophy: BrawlerTrophyRange) => {
    const params: ItemOwnershipParams = { brawlerId, trophyRange: trophy };
    return queryOptions({
      queryKey: queryKeys.statistics.itemOwnership(params),
      queryFn: ({ signal }) => statsApi.itemOwnership(params, { signal }).then(toItemOwnership),
    });
  },
  /**
   * 플레이어의 시즌 브롤러 통계(트로피전 = 브롤 패스 시즌 번호, 경쟁전 = 경쟁전 시즌 id). 캐시에는 모델을 둔다:
   * 서버가 받은 기본 조건(트로피전 · 최신 시즌) 값을 같은 키 · 같은 모양으로 initialData 에 넘긴다. 시즌이 없으면 부르지 않는다(skipToken).
   */
  playerSeasonStats: (tag: string, type: PlayerSeasonType, season: number | null) =>
    queryOptions({
      queryKey: queryKeys.player.seasonStats(tag, type, season?.toString() ?? ""),
      queryFn:
        season === null
          ? skipToken
          : ({ signal }) => playerSeasonStats(tag, type, season, { signal }).then(toPlayerSeasonStats),
    }),
};
