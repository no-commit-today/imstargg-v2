import { unstable_rethrow } from "next/navigation";
import { apiFetch, type FetchOpts } from "@/lib/http/client";
import type {
  BattleEventResponse,
  ListResponse,
  RotationBattleEventResponse,
} from "@/api/types";

export const eventApi = {
  rotation: (opts?: FetchOpts) =>
    apiFetch<ListResponse<RotationBattleEventResponse>>(`/v1/events/rotation`, opts),

  ranked: (opts?: FetchOpts) =>
    apiFetch<ListResponse<BattleEventResponse>>(`/v1/events/ranked`, opts),

  rankedOrEmpty: (opts?: FetchOpts): Promise<ListResponse<BattleEventResponse>> =>
    eventApi.ranked(opts).catch((e: unknown) => {
      unstable_rethrow(e);
      console.warn(
        `[eventApi] /v1/events/ranked 조회 실패: ${e instanceof Error ? e.message : String(e)}`,
      );
      return { content: [] };
    }),

  get: (id: number | string, opts?: FetchOpts) =>
    apiFetch<BattleEventResponse>(`/v1/events/${id}`, opts),

  search: (name: string, opts?: FetchOpts) =>
    apiFetch<ListResponse<BattleEventResponse>>(
      `/v1/event/search?name=${encodeURIComponent(name)}`,
      opts,
    ),
};
