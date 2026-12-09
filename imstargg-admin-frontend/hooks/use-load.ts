"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface LoadState<T> {
  source: () => Promise<T>;
  data: T | null;
  failed: boolean;
}

/**
 * 진입할 때와 `load` 가 바뀔 때 불러온다. 실패는 `failed` 로 돌려주고, 늦게 온 응답은 버린다.
 *
 * `load` 의 정체성이 불러올 대상이다. 모듈의 API 함수를 그대로 넘기거나 `useCallback` 으로 고정한다
 * (렌더마다 새 함수를 넘기면 계속 다시 불러온다). `load` 가 바뀌면 앞 대상의 데이터는 돌려주지 않고,
 * `reload` 는 지금 데이터를 둔 채 다시 불러온다.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T> | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(() => {
    const request = ++latestRequest.current;
    load().then(
      (data) => {
        if (request === latestRequest.current) setState({ source: load, data, failed: false });
      },
      () => {
        if (request !== latestRequest.current) return;
        setState((prev) => ({ source: load, data: prev?.source === load ? prev.data : null, failed: true }));
      },
    );
  }, [load]);

  useEffect(() => {
    const requests = latestRequest;
    reload();
    return () => {
      // 대상이 바뀌거나 화면을 떠나면 진행 중인 응답을 버린다
      requests.current++;
    };
  }, [reload]);

  const current = state?.source === load ? state : null;
  return { data: current?.data ?? null, failed: current?.failed ?? false, reload };
}
