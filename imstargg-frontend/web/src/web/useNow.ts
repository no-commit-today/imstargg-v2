"use client";

import { useSyncExternalStore } from "react";

/** 남은 시간 칩 · '최근 업데이트: n분 전' 은 큰 단위 하나라 30초마다면 충분하다. */
const TICK_MS = 30_000;

// 화면의 모든 칩이 함께 쓰는 시계 하나(칩마다 타이머를 두지 않는다).
let current = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      for (const l of listeners) l();
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
      // 다음에 붙는 화면이 멈춘 옛 시각으로 첫 그림을 그리지 않게 비운다.
      current = 0;
    }
  };
}

function getSnapshot(): number {
  if (current === 0) current = Date.now();
  return current;
}

/**
 * 지금 시각(ms). 서버 렌더와 수화 첫 렌더는 `serverNow`(서버가 그린 시각)라 HTML 글자가 같고,
 * 붙은 뒤에는 브라우저 시각으로 바뀌어 30초마다 다시 그린다. 그린 뒤 캐시에 남는 쪽(이벤트 목록 · 상세, 브롤러 목록 · 상세)의 상대 시간이 쓴다:
 * 다시 그리는 범위를 줄이려 시각 글자를 그리는 가장 작은 부품에서 부른다.
 */
export function useNow(serverNow: number): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => serverNow);
}
