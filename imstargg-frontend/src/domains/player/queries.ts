import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { playerApi } from "@/domains/player/api";
import { toPlayer, toPlayerBrawler, type Player, type PlayerBrawler } from "@/domains/player/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { SliceResponse } from "@/lib/http/types";

const SEARCH_PAGE_SIZE = 20;

export const playerQueries = {
  detail: (tag: string) =>
    queryOptions({
      queryKey: queryKeys.player.detail(tag),
      queryFn: ({ signal }) => playerApi.get(tag, { signal }).then(toPlayer),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  brawlers: (tag: string) =>
    queryOptions({
      queryKey: queryKeys.player.brawlers(tag),
      queryFn: ({ signal }) =>
        playerApi.brawlers(tag, { signal }).then((r) => r.content.map(toPlayerBrawler)),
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
};

export function usePlayer(tag: string, options?: { initialData?: Player }) {
  return useQuery({ ...playerQueries.detail(tag), initialData: options?.initialData });
}

export function usePlayerBrawlers(tag: string, options?: { initialData?: PlayerBrawler[] }) {
  return useQuery({ ...playerQueries.brawlers(tag), initialData: options?.initialData });
}

export function usePlayerSearch(
  q: string,
  options?: {
    /** 서버가 먼저 읽은 첫 쪽(모델) */
    initialPage?: SliceResponse<Player>;
    /** 서버 조회 시각(ms) — 신선도 계산용 */
    fetchedAt?: number;
  },
) {
  return useInfiniteQuery({
    ...playerQueries.search(q),
    select: (data) => ({ pages: data.pages.map((p) => p.content), pageParams: data.pageParams }),
    initialData: options?.initialPage
      ? { pages: [options.initialPage], pageParams: [0] }
      : undefined,
    initialDataUpdatedAt: options?.fetchedAt,
  });
}
