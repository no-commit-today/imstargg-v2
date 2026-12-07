import { apiFetch, type FetchOpts } from "@/lib/http/client";
import type {
  BrawlerInfoResponse,
  BrawlerResponse,
  BrawlerWithItemsResponse,
  ListResponse,
} from "@/api/types";

export const brawlerApi = {
  list: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlerResponse>>(`/v1/brawlers`, opts),

  get: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BrawlerWithItemsResponse>(`/v1/brawlers/${id}`, opts),

  info: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BrawlerInfoResponse>(`/v1/brawlers/${id}/info`, opts),
};
