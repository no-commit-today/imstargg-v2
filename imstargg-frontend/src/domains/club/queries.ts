import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { clubApi } from "@/domains/club/api";
import { toClub, type Club } from "@/domains/club/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import type { SliceResponse } from "@/lib/http/types";

const SEARCH_PAGE_SIZE = 20;
const SEARCH_PREVIEW_SIZE = 5;

export const clubQueries = {
  detail: (tag: string) =>
    queryOptions({
      queryKey: queryKeys.club.detail(tag),
      queryFn: ({ signal }) => clubApi.get(tag, { signal }).then(toClub),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  /** 무한 쿼리(쪽 = offset). 한 키를 두 모양으로 쓰지 않으므로 limit 20 만 이 모양이다. */
  search: (q: string, limit: number = SEARCH_PAGE_SIZE) =>
    infiniteQueryOptions({
      queryKey: queryKeys.club.search(q, limit),
      initialPageParam: 0,
      queryFn: ({ pageParam, signal }): Promise<SliceResponse<Club>> =>
        clubApi
          .search(q, pageParam, limit, { signal })
          .then((r) => ({ ...r, content: r.content.map(toClub) })),
      getNextPageParam: (lastPage, _pages, lastPageParam) =>
        lastPage.hasNext ? lastPageParam + limit : undefined,
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  /** 드롭다운 미리보기: 첫 5건 일반 쿼리(키 `search(q, 5)`). 무한 쿼리(`search(q, 20)`)와 키를 나눈다. */
  searchPreview: (q: string) => {
    const trimmed = q.trim();
    return queryOptions({
      queryKey: queryKeys.club.search(trimmed, SEARCH_PREVIEW_SIZE),
      queryFn: ({ signal }): Promise<SliceResponse<Club>> =>
        clubApi
          .search(trimmed, 0, SEARCH_PREVIEW_SIZE, { signal })
          .then((r) => ({ ...r, content: r.content.map(toClub) })),
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
};

export function useClub(tag: string, options?: { initialData?: Club }) {
  return useQuery({ ...clubQueries.detail(tag), initialData: options?.initialData });
}

export function useClubSearch(
  q: string,
  options?: {
    /** 서버가 먼저 읽은 첫 쪽(모델) */
    initialPage?: SliceResponse<Club>;
    /** 서버 조회 시각(ms) — 신선도 계산용 */
    fetchedAt?: number;
  },
) {
  return useInfiniteQuery({
    ...clubQueries.search(q),
    select: (data) => ({ pages: data.pages.map((p) => p.content), pageParams: data.pageParams }),
    initialData: options?.initialPage
      ? { pages: [options.initialPage], pageParams: [0] }
      : undefined,
    initialDataUpdatedAt: options?.fetchedAt,
  });
}
