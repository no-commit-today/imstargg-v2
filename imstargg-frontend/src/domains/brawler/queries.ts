import { queryOptions, useQuery } from "@tanstack/react-query";
import { brawlerApi } from "@/domains/brawler/api";
import {
  toBrawler,
  toBrawlerWithItems,
  type Brawler,
  type BrawlerWithItems,
} from "@/domains/brawler/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export const brawlerQueries = {
  list: () =>
    queryOptions({
      queryKey: queryKeys.brawler.list(),
      queryFn: ({ signal }) =>
        brawlerApi.list({ signal }).then((r) => r.content.map(toBrawler)),
      staleTime: QUERY_STALE_TIME.HOUR,
    }),
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.brawler.detail(id),
      queryFn: ({ signal }) => brawlerApi.get(id, { signal }).then(toBrawlerWithItems),
      staleTime: QUERY_STALE_TIME.HOUR,
    }),
  info: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.brawler.info(id),
      queryFn: ({ signal }) => brawlerApi.info(id, { signal }),
      staleTime: QUERY_STALE_TIME.HOUR,
    }),
  search: (name: string) => {
    const trimmed = name.trim();
    return queryOptions({
      queryKey: queryKeys.brawler.search(trimmed),
      queryFn: ({ signal }) =>
        brawlerApi.search(trimmed, { signal }).then((r) => r.content.map(toBrawler)),
      enabled: trimmed.length > 0,
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
};

export function useBrawler(
  id: number | string,
  options?: { initialData?: BrawlerWithItems },
) {
  return useQuery({ ...brawlerQueries.detail(id), initialData: options?.initialData });
}

export function useBrawlerSearch(name: string) {
  return useQuery(brawlerQueries.search(name));
}

export type { Brawler };
