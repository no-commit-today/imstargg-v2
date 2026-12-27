import { queryOptions } from "@tanstack/react-query";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent, toRotationEvent, type RotationEvent } from "@/domains/event/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

/** 종료 시각 바로 뒤에는 서버 목록이 아직 바뀌지 않았을 수 있어 조금 늦게 받는다. */
const ROTATION_REFETCH_DELAY_MS = 2_000;
/** 끝난 이벤트가 목록에 남아 있는 동안 다시 받는 간격. */
const ROTATION_RETRY_MS = 60_000;
/** 타이머가 받는 가장 긴 지연(넘으면 쉬지 않고 불린다). */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** 로테이션을 다시 받을 때까지의 시간(ms). 가장 이른 종료 시각 바로 뒤이고, 이미 끝난 이벤트가 남아 있으면 1분이다. 빈 목록은 받지 않는다. */
export function rotationRefetchInterval(rotation: readonly RotationEvent[] | undefined, now: number): number | false {
  if (!rotation?.length) return false;
  const left = Math.min(...rotation.map((r) => Date.parse(r.endTime))) - now;
  return left <= 0 ? ROTATION_RETRY_MS : Math.min(left + ROTATION_REFETCH_DELAY_MS, MAX_TIMER_MS);
}

export const eventQueries = {
  /**
   * 지금 열린 이벤트. 화면은 서버가 받은 목록을 첫 값으로 넘긴다. 열어 둔 화면에 끝난 이벤트가 '현재 진행 중' 으로 남지 않게
   * 종료 시각 뒤 다시 받는다. 보이지 않는 탭은 그때 받지 않으므로 돌아왔을 때 받는다.
   */
  rotation: () =>
    queryOptions({
      queryKey: queryKeys.event.rotation(),
      queryFn: ({ signal }) => eventApi.rotation({ signal }).then((r) => r.content.map(toRotationEvent)),
      refetchInterval: (query) => rotationRefetchInterval(query.state.data, Date.now()),
      refetchOnWindowFocus: true,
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
