import { queryOptions } from "@tanstack/react-query";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent } from "@/domains/event/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export const eventQueries = {
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.event.detail(id),
      queryFn: ({ signal }) => eventApi.get(id, { signal }).then(toBattleEvent),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  search: (name: string) => {
    const trimmed = name.trim();
    return queryOptions({
      queryKey: queryKeys.event.search(trimmed),
      queryFn: ({ signal }) =>
        eventApi.search(trimmed, { signal }).then((r) => r.content.map(toBattleEvent)),
      enabled: trimmed.length > 0,
      staleTime: QUERY_STALE_TIME.SHORT,
    });
  },
};
