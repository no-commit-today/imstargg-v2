import { queryOptions, useQuery } from "@tanstack/react-query";
import { eventApi } from "@/domains/event/api";
import {
  toBattleEvent,
  toRotationEvent,
  type BattleEvent,
  type RotationEvent,
} from "@/domains/event/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export const eventQueries = {
  rotation: () =>
    queryOptions({
      queryKey: queryKeys.event.rotation(),
      queryFn: ({ signal }) =>
        eventApi.rotation({ signal }).then((r) => r.content.map(toRotationEvent)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  ranked: () =>
    queryOptions({
      queryKey: queryKeys.event.ranked(),
      queryFn: ({ signal }) =>
        eventApi.ranked({ signal }).then((r) => r.content.map(toBattleEvent)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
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

export function useRotationEvents(options?: { initialData?: RotationEvent[] }) {
  return useQuery({
    ...eventQueries.rotation(),
    initialData: options?.initialData,
    // initialData를 즉시 stale로 간주하여 mount/focus 시 항상 최신 fetch 시도.
    initialDataUpdatedAt: 0,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    refetchInterval: (query) => {
      const data = query.state.data as RotationEvent[] | undefined;
      if (!data || data.length === 0) return false;
      const minEndMs = Math.min(...data.map((r) => new Date(r.endTime).getTime()));
      const remaining = minEndMs - Date.now();
      // 가장 빨리 만료되는 이벤트 종료 2초 후 refetch — 만료된 카드가 즉시 사라지도록.
      // 이미 만료된 상태라면 5초 후 재시도.
      return remaining > 0 ? remaining + 2_000 : 5_000;
    },
    // tab이 hidden 상태여도 interval 유지 — 복귀 시 만료된 카드가 그대로 보이지 않도록.
    refetchIntervalInBackground: true,
  });
}

export function useRankedEvents(options?: { initialData?: BattleEvent[] }) {
  return useQuery({ ...eventQueries.ranked(), initialData: options?.initialData });
}

export function useEvent(id: number | string, options?: { initialData?: BattleEvent }) {
  return useQuery({ ...eventQueries.detail(id), initialData: options?.initialData });
}

export function useEventSearch(name: string) {
  return useQuery(eventQueries.search(name));
}
