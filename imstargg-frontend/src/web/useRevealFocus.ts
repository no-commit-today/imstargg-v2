"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * [더 보기] 처럼 누르면 사라지는 단추 뒤에 새로 보인 첫 행으로 포커스를 옮긴다(포커스가 문서 처음으로 빠지지 않게).
 * 행 링크가 `linkRef(행 번호)` 를 받고, 보이기 직전에 `revealFrom(첫 새 행 번호)` 를 부른다.
 * 그 행이 그려진 첫 그림 뒤에 포커스를 옮긴다(다음 쪽을 받는 중이면 받아 그린 뒤).
 */
export function useRevealFocus() {
  const links = useRef(new Map<number, HTMLElement>());
  const pending = useRef<number | null>(null);

  useEffect(() => {
    const index = pending.current;
    if (index === null) return;
    const link = links.current.get(index);
    if (!link) return;
    pending.current = null;
    link.focus();
  });

  const linkRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      if (el) links.current.set(index, el);
      else links.current.delete(index);
    },
    [],
  );
  const revealFrom = useCallback((index: number) => {
    pending.current = index;
  }, []);

  return { linkRef, revealFrom };
}
