import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import { rethrowIfNextError } from "@/lib/http/rethrow";
import type { ListResponse } from "@/lib/http/types";
import type { BattleEventResponse, RotationBattleEventResponse } from "@/domains/event/dto";

export const eventApi = {
  rotation: (opts?: FetchOpts) =>
    apiFetch<ListResponse<RotationBattleEventResponse>>(`/v1/events/rotation`, opts),

  ranked: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BattleEventResponse>>(`/v1/events/ranked`, opts),

  rankedOrEmpty: (opts?: FetchOpts): Promise<ListResponse<BattleEventResponse>> =>
    eventApi.ranked(opts).catch((e: unknown) => {
      rethrowIfNextError(e);
      console.warn(
        `[eventApi] /v1/events/ranked 조회 실패: ${e instanceof Error ? e.message : String(e)}`,
      );
      return { content: [] };
    }),

  get: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BattleEventResponse>(`/v1/events/${id}`, opts),

  search: (name: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<BattleEventResponse>>(`/v1/event/search${buildQuery({ name })}`, opts),
};
