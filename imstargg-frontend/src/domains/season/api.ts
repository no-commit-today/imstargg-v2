import { apiFetch, type FetchOpts } from "@/lib/http/client";
import type { ListResponse } from "@/lib/http/types";
import type { BrawlPassSeasonResponse, RankedSeasonResponse } from "@/domains/season/dto";

export const seasonApi = {
  brawlPass: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BrawlPassSeasonResponse>>("/v1/seasons/brawl-pass", opts),
  ranked: (opts?: FetchOpts) =>
    apiFetch<ListResponse<RankedSeasonResponse>>("/v1/seasons/ranked", opts),
};
