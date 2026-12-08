import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import type { ListResponse } from "@/lib/http/types";
import type {
  BrawlerInfoResponse,
  BrawlerResponse,
  BrawlerWithItemsResponse,
} from "@/domains/brawler/dto";

export const brawlerApi = {
  list: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerResponse>>(`/v1/brawlers`, opts),

  get: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BrawlerWithItemsResponse>(`/v1/brawlers/${id}`, opts),

  info: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BrawlerInfoResponse>(`/v1/brawlers/${id}/info`, opts),

  search: (name: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerResponse>>(`/v1/brawler/search${buildQuery({ name })}`, opts),
};
