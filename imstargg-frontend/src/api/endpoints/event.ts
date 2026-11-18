import { unstable_rethrow } from "next/navigation";
import { apiFetch, type FetchOpts } from "@/api/client";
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

  // 서버(빌드·SSR·사이트맵)에서 부른다. 맵 풀이 실패해도 로테이션은 그대로 쓰이도록 빈 목록으로 대신한다.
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
