import { apiFetch, type FetchOpts } from "@/lib/http/client";
import { toUrlPath } from "@/lib/tag";
import type { ClubResponse } from "@/api/types";
import type { SliceResponse } from "@/lib/http/types";

export const clubApi = {
  get: (tag: string, opts?: FetchOpts) =>
    apiFetch<ClubResponse>(`/v1/clubs/${toUrlPath(tag)}`, opts),

  search: (
    q: string,
    offset: number,
    limit: number,
    opts?: FetchOpts,
  ) =>
    apiFetch<SliceResponse<ClubResponse>>(
      `/v1/club/search?q=${encodeURIComponent(q)}&offset=${offset}&limit=${limit}`,
      opts,
    ),
};
