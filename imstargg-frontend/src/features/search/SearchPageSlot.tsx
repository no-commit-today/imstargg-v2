"use client";

import { useSyncExternalStore } from "react";
import clsx from "clsx";

// 검색 화면(page)의 목록 자리. 칸은 헤더 막대 안에 있고 목록은 헤더 아래 문서 흐름에 있어야 한다
// (헤더 글자색 · 포커스 색을 물려받지 않게). 자리 요소는 한 화면에 하나라 모듈 단위로 기억한다.

const slotListeners = new Set<() => void>();
let slotElement: HTMLElement | null = null;

function setSlot(el: HTMLElement | null): void {
  slotElement = el;
  for (const listener of slotListeners) listener();
}

function subscribeSlot(listener: () => void): () => void {
  slotListeners.add(listener);
  return () => {
    slotListeners.delete(listener);
  };
}

/** 지금 붙어 있는 목록 자리(없으면 null). 서버 · 수화 첫 렌더는 null. */
export function usePageSlot(): HTMLElement | null {
  return useSyncExternalStore(
    subscribeSlot,
    () => slotElement,
    () => null,
  );
}

/**
 * 검색 화면(1024 미만 `/search`)에서 `HeaderSearchField variant="page"` 의 목록(최근 검색 · 미리보기)이 깔리는 자리.
 * 헤더 바로 아래 본문 첫 자리에 둔다. 1024 이상에서는 숨는다. 목록이 없을 때는 빈 자리다.
 */
export function SearchPageSlot({ className }: { className?: string }) {
  return <div ref={setSlot} className={clsx("lg:hidden", className)} />;
}
