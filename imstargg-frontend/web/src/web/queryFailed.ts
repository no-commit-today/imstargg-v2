import { useCallback, useEffect, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";

type RetryQuery<T> = Pick<UseQueryResult<T>, "data" | "isPlaceholderData" | "isError" | "errorUpdatedAt" | "refetch">;

/**
 * 사용자가 누른 다시 시도. 결과에 쿼리 키가 없어 그때의 오류 시각으로 그 쿼리를 알아본다(다른 키는 오류 시각이 다르다).
 * 한계: 오류 시각은 ms 라, 한 훅에서 두 키가 같은 ms 에 실패하면 다시 시도가 다른 키로 섞일 수 있다(실제로는 매우 드물다).
 */
type Asked = { errorUpdatedAt: number };

export type Retry<T> = {
  /** 오류 상태를 보일 때인가: 진짜 값 없이 실패했거나, 사용자가 누른 다시 시도가 끝나지 않았다. */
  failed: boolean;
  /** 사용자가 [다시 시도] 를 눌러 시작한 받기가 끝날 때까지만 참이다(진행 중 단추). */
  retrying: boolean;
  /** [다시 시도]. 실패한 쿼리만 다시 받는다. */
  retry: () => void;
  /** 쿼리의 값. 다시 시도하는 동안은 `keepPreviousData` 가 깔아 둔 앞 조건의 값을 숨긴다(보이면 오류 상태가 앞 표로 바뀐다). */
  data: T | undefined;
  /**
   * 다시 시도가 성공해 단추가 사라지면 포커스를 받을 요소(카드 · 절 제목). 제목처럼 포커스할 수 없는 요소면 옮길 때
   * `tabindex="-1"` 을 단다: 마크업에 미리 두지 않아 서버 HTML(ISR 쪽 첫 HTML)이 그대로다.
   * JSX `ref` 로 바로 붙이는 화면은 돌려받은 값을 꺼내 쓴다: 객체째 두면 React Compiler 검사가 객체 전체를 ref 로 본다.
   */
  focusRef: (el: HTMLElement | null) => void;
};

/**
 * 오류 상태와 [다시 시도] 의 한 곳. react-query 는 값 없는 쿼리를 다시 받기 시작하면 상태를 `pending` 으로 되돌려
 * `isError` 가 거짓이 된다: 사용자가 누른 다시 시도 동안은 그래도 실패로 보아 오류 상태와 진행 중 단추가 그 자리에 남는다.
 * 저절로 다시 받는 것(실패만 남은 조건으로 돌아옴 등)은 실패로 보지 않는다: 받는 중(앞 표 바쁨 · 덩어리)이고, 그 받기가 다시
 * 실패하면 그때 오류 상태다. 캐시의 `errorUpdateCount` 는 성공해도 0 으로 돌아가지 않아 읽지 않는다.
 * 진짜 값이 있으면(`keepPreviousData` 의 앞 값은 값으로 치지 않는다) 실패가 아니라, 실패 → 성공 뒤의 다시 받기에는 결과가 남는다.
 *
 * 누른 다시 시도가 성공하면 단추가 사라져 포커스가 문서 처음으로 빠진다: 그때(포커스가 `<body>`) `focusRef` 를 붙인 요소로 옮긴다.
 * 받는 동안 다른 곳으로 옮긴 포커스는 빼앗지 않는다.
 */
export function useRetry<T>(query: RetryQuery<T>): Retry<T> {
  const [pending, setPending] = useState<Asked | null>(null);
  const hasData = query.data !== undefined && !query.isPlaceholderData;
  const retrying = !hasData && pending !== null && pending.errorUpdatedAt === query.errorUpdatedAt;
  const failed = !hasData && (query.isError || retrying);

  // 성공 뒤 포커스는 단추를 지운 커밋 뒤에 옮긴다. 받기의 promise 가 끝나는 때와 화면이 값을 받는 때의 차례는 정해져 있지 않아
  // 상태(pending)가 아니라 누를 때 적어 둔 ref 로 본다(BattleList 와 같은 방식).
  const asked = useRef<Asked | null>(null);
  const target = useRef<HTMLElement | null>(null);
  const focusRef = useCallback((el: HTMLElement | null) => {
    target.current = el;
  }, []);
  const { errorUpdatedAt } = query;
  useEffect(() => {
    const a = asked.current;
    if (a === null) return;
    // 다시 실패했거나(오류 시각이 바뀜) 다른 조건으로 옮겨 갔다: 이 다시 시도는 끝났다.
    if (a.errorUpdatedAt !== errorUpdatedAt) {
      asked.current = null;
      return;
    }
    if (!hasData) return;
    asked.current = null;
    const active = document.activeElement;
    const el = target.current;
    if (el === null || (active !== null && active !== document.body)) return;
    // 링크 · summary 처럼 포커스할 수 있는 요소는 그대로 옮긴다. 옮겨지지 않았을 때만(제목) tabindex 를 달고 다시 옮긴다.
    el.focus();
    if (document.activeElement !== el) {
      el.setAttribute("tabindex", "-1");
      el.focus();
    }
  }, [hasData, errorUpdatedAt]);

  const retry = () => {
    if (!query.isError) return;
    const token: Asked = { errorUpdatedAt: query.errorUpdatedAt };
    asked.current = token;
    setPending(token);
    // 앞 다시 시도가 늦게 끝나도 그 뒤에 누른 다시 시도를 풀지 않는다.
    void query.refetch().finally(() => setPending((p) => (p === token ? null : p)));
  };

  return { failed, retrying, retry, data: retrying ? undefined : query.data, focusRef };
}
