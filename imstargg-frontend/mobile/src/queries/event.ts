import { queryOptions } from "@tanstack/react-query";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent, type BattleEvent } from "@/domains/event/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { whenNotFound } from "./whenNotFound";

/** 없는 이벤트는 `null` 이다. 까닭은 `playerProfile` 과 같다. 공유 `eventQueries.detail` 을 부르지 않는다. */
export const eventDetail = (id: number | string) =>
  queryOptions({
    queryKey: queryKeys.event.detail(id),
    queryFn: ({ signal }): Promise<BattleEvent | null> => eventApi.get(id, { signal }).then(toBattleEvent).catch(whenNotFound(null)),
    staleTime: QUERY_STALE_TIME.HOUR,
  });
