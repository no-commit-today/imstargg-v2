import { apiFetch, buildQuery, type FetchOpts } from "@/lib/http/client";
import { toUrlPath } from "@/lib/tag";
import type { SliceResponse } from "@/lib/http/types";
import type { BattleResponse } from "@/domains/battle/dto";

export interface PlayerBattlesParams {
  offset: number;
  limit: number;
}

export const battleApi = {
  playerBattles: (tag: string, params: PlayerBattlesParams, opts?: FetchOpts) =>
    apiFetch<SliceResponse<BattleResponse>>(
      `/v1/players/${toUrlPath(tag)}/battles${buildQuery({ ...params })}`,
      opts,
    ),
};
