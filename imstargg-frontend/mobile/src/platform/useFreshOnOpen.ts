import { useCallback, useState } from "react";
import { QUERY_STALE_TIME } from "@/lib/cache";

/**
 * 열 때마다 새로 받는 화면의 `staleTime`. 이 화면을 열기 전에 받은 값은 먼저 보이고 다시 받는다.
 * 화면에서 한 번 부르고 탭에는 돌려받은 것을 내려 준다. 탭 안에서 부르면 탭을 오갈 때마다 다시 받는다.
 */
export function useFreshOnOpen(): (query: { state: { dataUpdatedAt: number } }) => number {
  const [openedAt] = useState(Date.now);
  return useCallback((query) => (query.state.dataUpdatedAt < openedAt ? 0 : QUERY_STALE_TIME.SHORT), [openedAt]);
}
