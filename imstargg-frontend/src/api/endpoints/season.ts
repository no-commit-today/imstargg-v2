import { apiFetch, type FetchOpts } from "@/lib/http/client";
import type {
  BrawlPassSeasonResponse,
  ListResponse,
  RankedSeasonResponse,
} from "@/api/types";

export const seasonApi = {
  brawlPass: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlPassSeasonResponse>>("/v1/seasons/brawl-pass", opts),
  ranked: (opts?: FetchOpts) =>
    apiFetch<ListResponse<RankedSeasonResponse>>("/v1/seasons/ranked", opts),
};
