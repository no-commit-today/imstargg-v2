import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import type { ListResponse } from "@/lib/http/types";
import { toUrlPath } from "@/lib/tag";
import type {
  BrawlerEnemyResultStatisticsItemResponse,
  BrawlerItemOwnershipStatisticsResponse,
  BrawlerPairResultStatisticsItemResponse,
  BrawlerRankStatisticsResponse,
  BrawlerResultStatisticsResponse,
  BrawlerTrioResultStatisticsItemResponse,
  BrawlerTrophyRangeDto,
  PlayerBrawlerRoleStatisticsResponse,
  PlayerBrawlerStatisticsResponse,
  StatisticsPatchResponse,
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

export type PairResultParams = {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  patchDate: string;
};

export type TrioResultParams = {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  patchDate: string;
};

export type EnemyResultParams = {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  patchDate: string;
};

export type ItemOwnershipParams = {
  brawlerId: number;
  trophyRange: BrawlerTrophyRangeDto;
};

export const statisticsApi = {
  patches: (opts?: FetchOpts) =>
    apiFetch<ListResponse<StatisticsPatchResponse>>("/v1/statistics/patches", opts),

  brawlerResult: (p: BrawlerResultParams, opts?: FetchOpts) =>
    apiFetch<BrawlerResultStatisticsResponse>(
      `/v1/statistics/brawler/result${buildQuery(p)}`,
      opts,
    ),

  brawlerRank: (p: BrawlerRankParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerRankStatisticsResponse>>(
      `/v1/statistics/brawler/rank${buildQuery(p)}`,
      opts,
    ),

  pairResult: (p: PairResultParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerPairResultStatisticsItemResponse>>(
      `/v1/statistics/brawler/pair/result${buildQuery(p)}`,
      opts,
    ),

  trioResult: (p: TrioResultParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerTrioResultStatisticsItemResponse>>(
      `/v1/statistics/brawler/trio/result${buildQuery(p)}`,
      opts,
    ),

  enemyResult: (p: EnemyResultParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerEnemyResultStatisticsItemResponse>>(
      `/v1/statistics/brawler/enemy/result${buildQuery(p)}`,
      opts,
    ),

  itemOwnership: (p: ItemOwnershipParams, opts?: FetchOpts) =>
    apiFetch<BrawlerItemOwnershipStatisticsResponse>(
      `/v1/statistics/brawler/item/ownership${buildQuery(p)}`,
      opts,
    ),
};

export type PlayerSeasonType = "trophy" | "ranked";

/** trophy 는 브롤패스 시즌 번호(seasonNumber), ranked 는 경쟁전 시즌 id(seasonId). */
function playerSeasonPath(tag: string, kind: "brawler" | "brawler-role", type: PlayerSeasonType, season: number) {
  const base = `/v1/statistics/players/${toUrlPath(tag)}/${kind}`;
  return type === "trophy"
    ? `${base}/ranked?seasonNumber=${season}`
    : `${base}/solo-ranked?seasonId=${season}`;
}

export function playerSeasonStats(tag: string, type: PlayerSeasonType, season: number, opts?: FetchOpts) {
  return apiFetch<PlayerBrawlerStatisticsResponse>(playerSeasonPath(tag, "brawler", type, season), opts);
}

export function playerSeasonRoleStats(tag: string, type: PlayerSeasonType, season: number, opts?: FetchOpts) {
  return apiFetch<PlayerBrawlerRoleStatisticsResponse>(playerSeasonPath(tag, "brawler-role", type, season), opts);
}
