import { apiFetch, type FetchOpts } from "@/api/client";
import type {
  BrawlerEnemyResultStatisticsItemResponse,
  BrawlerItemOwnershipStatisticsResponse,
  BrawlerPairResultStatisticsItemResponse,
  BrawlerRankStatisticsResponse,
  BrawlerResultDailyStatisticsResponse,
  BrawlerResultStatisticsResponse,
  BrawlerTrioResultStatisticsItemResponse,
  BrawlerTrophyRangeDto,
  ListResponse,
  StatisticsPatchResponse,
  StatsDateRangeDto,
  StatsTierRangeDto,
} from "@/api/types";

function buildQuery(params: object): string {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== null,
  );
  if (entries.length === 0) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of entries) sp.set(k, String(v));
  return `?${sp.toString()}`;
}

export interface BrawlerResultParams {
  tierRange: StatsTierRangeDto;
  dateRange?: StatsDateRangeDto;
  patchDate?: string;
  eventId?: number;
}

export interface BrawlerRankParams {
  eventId: number;
  tierRange: StatsTierRangeDto;
  dateRange?: StatsDateRangeDto;
  patchDate?: string;
}

export interface PairResultParams {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  dateRange?: StatsDateRangeDto;
  patchDate?: string;
}

export interface TrioResultParams {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  dateRange?: StatsDateRangeDto;
  patchDate?: string;
}

export interface EnemyResultParams {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  dateRange?: StatsDateRangeDto;
  patchDate?: string;
}

export interface DailyParams {
  brawlerId: number;
  tierRange: StatsTierRangeDto;
  dateRange: StatsDateRangeDto;
}

export interface ItemOwnershipParams {
  brawlerId: number;
  trophyRange: BrawlerTrophyRangeDto;
}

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

  daily: (p: DailyParams, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerResultDailyStatisticsResponse>>(
      `/v1/statistics/brawler/result/daily${buildQuery(p)}`,
      opts,
    ),

  itemOwnership: (p: ItemOwnershipParams, opts?: FetchOpts) =>
    apiFetch<BrawlerItemOwnershipStatisticsResponse>(
      `/v1/statistics/brawler/item/ownership${buildQuery(p)}`,
      opts,
    ),
};
