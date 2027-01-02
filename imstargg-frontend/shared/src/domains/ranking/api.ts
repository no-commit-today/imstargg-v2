import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import type { ListResponse } from "@/lib/http/types";
import type {
  BrawlerRankingResponse,
  ClubRankingResponse,
  PlayerRankingResponse,
} from "@/domains/ranking/dto";

export const rankingApi = {
  players: (country: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<PlayerRankingResponse>>(
      `/v1/ranking/players${buildQuery({ country })}`,
      opts,
    ),

  brawlers: (brawlerId: number, country: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerRankingResponse>>(
      `/v1/ranking/brawlers/${brawlerId}${buildQuery({ country })}`,
      opts,
    ),

  clubs: (country: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<ClubRankingResponse>>(
      `/v1/ranking/clubs${buildQuery({ country })}`,
      opts,
    ),
};
