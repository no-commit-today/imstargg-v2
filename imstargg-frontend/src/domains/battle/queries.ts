import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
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

export function usePlayerBattles(
  tag: string,
  options?: {
    /** 서버가 먼저 읽은 첫 쪽(모델) */
    initialPage?: SliceResponse<Battle>;
    /** 서버 조회 시각(ms) — 신선도 계산용 */
    fetchedAt?: number;
  },
) {
  return useInfiniteQuery({
    ...battleQueries.playerBattles(tag),
    select: (data) => ({ pages: data.pages.map((p) => p.content), pageParams: data.pageParams }),
    initialData: options?.initialPage
      ? { pages: [options.initialPage], pageParams: [0] }
      : undefined,
    initialDataUpdatedAt: options?.fetchedAt,
  });
}
