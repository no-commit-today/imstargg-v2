import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { BattleEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import { useRetry, type Retry } from "~/platform/useRetry";
import { eventDetail } from "~/queries/event";

export interface ShownEvent {
  event: BattleEvent;
  /** 로테이션의 종료 시각. 지금 로테이션에 없으면 null. */
  endTime: string | null;
  /** 이번 시즌의 경쟁전 맵이다. */
  ranked: boolean;
}

/**
 * 이벤트와 지금의 상태. null 은 없는 이벤트, undefined 는 아직 모르는 것이다.
 * 로테이션과 경쟁전 목록의 줄이 상세와 같은 모양이라, 거기에 있으면 상세를 기다리지 않고 상세만 받지 못해도 보인다.
 */
export function useEvent(id: number): { shown: ShownEvent | null | undefined; detail: Retry<BattleEvent | null> } {
  const query = useQuery(eventDetail(id));
  const detail = useRetry(query);
  const open = useQuery(eventQueries.rotation()).data?.find((one) => one.event.id === id);
  const map = useQuery(eventQueries.ranked()).data?.find((one) => one.id === id);
  const known = query.data === null ? null : (query.data ?? open?.event ?? map);
  // 상세를 받지 못한 이벤트가 로테이션에서 빠져도 보던 화면이 오류로 바뀌지 않게 마지막으로 안 것을 남긴다
  const [last, setLast] = useState(known);
  if (known !== undefined && known !== last) setLast(known);
  const event = known === undefined ? last : known;
  return { shown: event && { event, endTime: open?.endTime ?? null, ranked: map !== undefined }, detail };
}
