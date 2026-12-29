import { queryOptions } from "@tanstack/react-query";
import { queryKeys } from "@/domains/queryKeys";
import { seasonApi } from "@/domains/season/api";
import { QUERY_STALE_TIME } from "@/lib/cache";

/** 브롤패스 시즌의 번호. 응답은 오래된 것부터라 뒤집어 최신을 앞에 둔다. */
export const brawlPassSeasons = () =>
  queryOptions({
    queryKey: queryKeys.season.brawlPass(),
    queryFn: ({ signal }) => seasonApi.brawlPass({ signal }).then(({ content }) => content.map(({ number }) => number).reverse()),
    staleTime: QUERY_STALE_TIME.HOUR,
  });

/** 경쟁전 시즌의 id. 최신이 앞이다. */
export const rankedSeasons = () =>
  queryOptions({
    queryKey: queryKeys.season.ranked(),
    queryFn: ({ signal }) => seasonApi.ranked({ signal }).then(({ content }) => content.map(({ id }) => id).reverse()),
    staleTime: QUERY_STALE_TIME.HOUR,
  });
