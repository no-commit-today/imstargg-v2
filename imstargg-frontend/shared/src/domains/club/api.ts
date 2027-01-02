import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import { toUrlPath } from "@/lib/tag";
import type { SliceResponse } from "@/lib/http/types";
import type { ClubResponse } from "@/domains/club/dto";

export const clubApi = {
  get: (tag: string, opts?: FetchOpts) =>
    apiFetch<ClubResponse>(`/v1/clubs/${toUrlPath(tag)}`, opts),

  search: (q: string, offset: number, limit: number, opts?: FetchOpts) =>
    apiFetch<SliceResponse<ClubResponse>>(
      `/v1/club/search${buildQuery({ q, offset, limit })}`,
      opts,
    ),
};
