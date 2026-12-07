import { infiniteQueryOptions } from "@tanstack/react-query";
import { battleApi } from "@/domains/battle/api";
import { toBattle, type Battle } from "@/domains/battle/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { SliceResponse } from "@/lib/http/types";

export const BATTLES_PAGE_SIZE = 25;

export const battleQueries = {
  /** 무한 쿼리(쪽 = offset, 25개씩). 캐시에는 모델을 둔다. */
  playerBattles: (tag: string) =>
    infiniteQueryOptions({
      queryKey: queryKeys.player.battles(tag),
      initialPageParam: 0,
      queryFn: ({ pageParam, signal }): Promise<SliceResponse<Battle>> =>
        battleApi
          .playerBattles(tag, { offset: pageParam, limit: BATTLES_PAGE_SIZE }, { signal })
          .then((r) => ({ ...r, content: r.content.map(toBattle) })),
      getNextPageParam: (lastPage, _pages, lastPageParam) =>
        lastPage.hasNext ? lastPageParam + BATTLES_PAGE_SIZE : undefined,
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
};
