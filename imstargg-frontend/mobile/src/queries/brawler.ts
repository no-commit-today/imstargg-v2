import { queryOptions } from "@tanstack/react-query";
import { brawlerApi } from "@/domains/brawler/api";
import type { BrawlerInfoResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems, type BrawlerWithItems } from "@/domains/brawler/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { whenNotFound } from "./whenNotFound";

/** 없는 브롤러는 `null` 이다. 까닭은 `playerProfile` 과 같다. 공유 `brawlerQueries.detail` 을 부르지 않는다. */
export const brawlerDetail = (id: number) =>
  queryOptions({
    queryKey: queryKeys.brawler.detail(id),
    queryFn: ({ signal }): Promise<BrawlerWithItems | null> => brawlerApi.get(id, { signal }).then(toBrawlerWithItems).catch(whenNotFound(null)),
    staleTime: QUERY_STALE_TIME.HOUR,
  });

/** 정보 문서가 아직 없는 브롤러는 `null` 이다. 공유 `brawlerQueries.info` 를 부르지 않는다. */
export const brawlerInfo = (id: number) =>
  queryOptions({
    queryKey: queryKeys.brawler.info(id),
    queryFn: ({ signal }): Promise<BrawlerInfoResponse | null> => brawlerApi.info(id, { signal }).catch(whenNotFound(null)),
    staleTime: QUERY_STALE_TIME.HOUR,
  });
