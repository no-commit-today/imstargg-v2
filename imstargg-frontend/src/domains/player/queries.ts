import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { playerApi } from "@/domains/player/api";
import { toPlayer, type Player } from "@/domains/player/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { SliceResponse } from "@/lib/http/types";

const SEARCH_PAGE_SIZE = 20;
const SEARCH_PREVIEW_SIZE = 5;

export const playerQueries = {
  detail: (tag: string) =>
    queryOptions({
      queryKey: queryKeys.player.detail(tag),
      queryFn: ({ signal }) => playerApi.get(tag, { signal }).then(toPlayer),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  /** 무한 쿼리(쪽 = offset). 한 키를 두 모양으로 쓰지 않으므로 limit 20 만 이 모양이다. */
  search: (q: string, limit: number = SEARCH_PAGE_SIZE) =>
    infiniteQueryOptions({
      queryKey: queryKeys.player.search(q, limit),
      initialPageParam: 0,
      queryFn: ({ pageParam, signal }): Promise<SliceResponse<Player>> =>
        playerApi
          .search(q, pageParam, limit, { signal })
          .then((r) => ({ ...r, content: r.content.map(toPlayer) })),
      getNextPageParam: (lastPage, _pages, lastPageParam) =>
        lastPage.hasNext ? lastPageParam + limit : undefined,
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  /** 드롭다운 미리보기: 첫 5건 일반 쿼리(키 `search(q, 5)`). 무한 쿼리(`search(q, 20)`)와 키를 나눈다. */
  searchPreview: (q: string) => {
    const trimmed = q.trim();
    return queryOptions({
      queryKey: queryKeys.player.search(trimmed, SEARCH_PREVIEW_SIZE),
      queryFn: ({ signal }): Promise<SliceResponse<Player>> =>
        playerApi
          .search(trimmed, 0, SEARCH_PREVIEW_SIZE, { signal })
          .then((r) => ({ ...r, content: r.content.map(toPlayer) })),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
};
