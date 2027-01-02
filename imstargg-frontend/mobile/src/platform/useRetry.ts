import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import { recheckOnline } from "./queryManagers";
import { useIsOnline } from "./useIsOnline";

/** useQuery 와 useInfiniteQuery 의 결과를 함께 받는다. */
type Query<T> = Pick<UseQueryResult<T>, "data" | "isPlaceholderData" | "isError" | "errorUpdatedAt"> & { refetch: () => Promise<unknown> };

export interface Retry<T> {
  /** 진짜 값이 없고 연결도 없다. 실패보다 먼저 본다. */
  offline: boolean;
  /** 진짜 값 없이 실패했거나, 누른 다시 시도가 끝나지 않았다. */
  failed: boolean;
  /** 누른 다시 시도가 끝날 때까지 참이다. */
  retrying: boolean;
  /** 연결이 없으면 기기에 다시 묻고, 실패했으면 그 조회를 다시 받는다. */
  retry: () => void;
  /** 다시 시도하는 동안과 연결이 없을 때는 앞 조건의 값을 숨긴다. */
  data: T | undefined;
}

/**
 * 조회의 실패 · 연결 없음과 [다시 시도]. 웹의 `useRetry` 와 같은 규칙이다.
 * 값 없는 조회를 다시 받으면 `isError` 가 거짓이 되므로, 누른 다시 시도는 그때의 오류 시각으로 기억해 끝날 때까지 실패로 본다.
 * 저절로 다시 받는 것은 실패로 보지 않는다. `null` 도 값이고, 앞 조건의 값(`isPlaceholderData`)은 값으로 치지 않는다.
 */
export function useRetry<T>(query: Query<T>): Retry<T> {
  const online = useIsOnline();
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const hasData = query.data !== undefined && !query.isPlaceholderData;
  const again = !hasData && askedAt !== null && askedAt === query.errorUpdatedAt;
  const offline = !hasData && !online;

  const retry = () => {
    if (offline) {
      setChecking(true);
      void recheckOnline().finally(() => setChecking(false));
      return;
    }
    if (!query.isError) return;
    const token = query.errorUpdatedAt;
    setAskedAt(token);
    // 늦게 끝난 앞 다시 시도가 그 뒤에 누른 것을 풀지 않는다
    void query.refetch().finally(() => setAskedAt((now) => (now === token ? null : now)));
  };

  return {
    offline,
    failed: !hasData && !offline && (query.isError || again),
    retrying: offline ? checking : again,
    retry,
    data: again || offline ? undefined : query.data,
  };
}
