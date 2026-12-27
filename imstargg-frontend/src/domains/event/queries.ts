import { queryOptions } from "@tanstack/react-query";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent, toRotationEvent } from "@/domains/event/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export const eventQueries = {
  /** 지금 열린 이벤트. 화면은 서버가 받은 목록을 첫 값으로 넘긴다. */
  rotation: () =>
    queryOptions({
      queryKey: queryKeys.event.rotation(),
      queryFn: ({ signal }) => eventApi.rotation({ signal }).then((r) => r.content.map(toRotationEvent)),
    }),
  /** 이번 시즌 경쟁전 맵. */
  ranked: () =>
    queryOptions({
      queryKey: queryKeys.event.ranked(),
      queryFn: ({ signal }) => eventApi.ranked({ signal }).then((r) => r.content.map(toBattleEvent)),
      staleTime: QUERY_STALE_TIME.HOUR,
    }),
  detail: (id: number | string) =>
    queryOptions({
      queryKey: queryKeys.event.detail(id),
      queryFn: ({ signal }) => eventApi.get(id, { signal }).then(toBattleEvent),
    }),
  search: (name: string) => {
    const trimmed = name.trim();
    return queryOptions({
      queryKey: queryKeys.event.search(trimmed),
      queryFn: ({ signal }) =>
        eventApi.search(trimmed, { signal }).then((r) => r.content.map(toBattleEvent)),
      enabled: trimmed.length > 0,
    });
  },
};
