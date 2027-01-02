import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import { toUrlPath } from "@/lib/tag";
import type { ListResponse, SliceResponse } from "@/lib/http/types";
import type { PlayerBrawlerResponse, PlayerResponse } from "@/domains/player/dto";

export const playerApi = {
  get: (tag: string, opts?: FetchOpts) =>
    apiFetch<PlayerResponse>(`/v1/players/${toUrlPath(tag)}`, opts),

  brawlers: (tag: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<PlayerBrawlerResponse>>(
      `/v1/players/${toUrlPath(tag)}/brawlers`,
      opts,
    ),

  search: (q: string, offset: number, limit: number, opts?: FetchOpts) =>
    apiFetch<SliceResponse<PlayerResponse>>(
      `/v1/player/search${buildQuery({ q, offset, limit })}`,
      opts,
    ),
};
