import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import type { ListResponse } from "@/lib/http/types";
import { toUrlPath } from "@/lib/tag";
import type {
  BrawlerEnemyResultStatsItemResponse,
  BrawlerEventResultStatsItemResponse,
  BrawlerItemOwnershipStatsResponse,
  BrawlerPairResultStatsItemResponse,
  BrawlerRankStatsResponse,
  BrawlerResultStatsResponse,
  BrawlerTrioResultStatsItemResponse,
  BrawlerTrophyRangeDto,
  PlayerBrawlerStatsResponse,
  PlayerPercentileResponse,
  StatsPatchResponse,
  StatsTierRangeDto,
} from "@/domains/statistics/dto";
export type BrawlerResultParams = {
  tierRange: StatsTierRangeDto;
  patchDate: string;
  eventId?: number;
};

export type BrawlerRankParams = {
  eventId: number;
  tierRange: StatsTierRangeDto;
  patchDate: string;
};

/** 한 브롤러 기준 통계(이벤트별 · 2인 · 3인 · 상대)의 쿼리 인자. 네 경로가 같은 계약이다. */
export type BrawlerCombinationParams = {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  patchDate: string;
};

export type ItemOwnershipParams = {
  brawlerId: number;
  trophyRange: BrawlerTrophyRangeDto;
};

export const statsApi = {
  patches: (opts?: FetchOpts) =>
    apiFetch<ListResponse<StatsPatchResponse>>("/v1/statistics/patches", opts),

  brawlerResult: (p: BrawlerResultParams, opts?: FetchOpts) =>
    apiFetch<BrawlerResultStatsResponse>(
      `/v1/statistics/brawler/result${buildQuery(p)}`,
      opts,
    ),

  brawlerRank: (p: BrawlerRankParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerRankStatsResponse>>(
      `/v1/statistics/brawler/rank${buildQuery(p)}`,
      opts,
    ),

  eventResult: (p: BrawlerCombinationParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerEventResultStatsItemResponse>>(
      `/v1/statistics/brawler/event/result${buildQuery(p)}`,
      opts,
    ),

  pairResult: (p: BrawlerCombinationParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerPairResultStatsItemResponse>>(
      `/v1/statistics/brawler/pair/result${buildQuery(p)}`,
      opts,
    ),

  trioResult: (p: BrawlerCombinationParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerTrioResultStatsItemResponse>>(
      `/v1/statistics/brawler/trio/result${buildQuery(p)}`,
      opts,
    ),

  enemyResult: (p: BrawlerCombinationParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerEnemyResultStatsItemResponse>>(
      `/v1/statistics/brawler/enemy/result${buildQuery(p)}`,
      opts,
    ),

  itemOwnership: (p: ItemOwnershipParams, opts?: FetchOpts) =>
    apiFetch<BrawlerItemOwnershipStatsResponse>(
      `/v1/statistics/brawler/item/ownership${buildQuery(p)}`,
      opts,
    ),

  playerPercentile: (tag: string, opts?: FetchOpts) =>
    apiFetch<PlayerPercentileResponse>(
      `/v1/statistics/players/${toUrlPath(tag)}/percentile`,
      opts,
    ),
};

export type PlayerSeasonType = "trophy" | "ranked";

/** trophy 는 브롤패스 시즌 번호(seasonNumber), ranked 는 경쟁전 시즌 id(seasonId). */
function playerSeasonPath(tag: string, type: PlayerSeasonType, season: number) {
  const base = `/v1/statistics/players/${toUrlPath(tag)}/brawler`;
  return type === "trophy"
    ? `${base}/ranked?seasonNumber=${season}`
    : `${base}/solo-ranked?seasonId=${season}`;
}

export function playerSeasonStats(tag: string, type: PlayerSeasonType, season: number, opts?: FetchOpts) {
  return apiFetch<PlayerBrawlerStatsResponse>(playerSeasonPath(tag, type, season), opts);
}
