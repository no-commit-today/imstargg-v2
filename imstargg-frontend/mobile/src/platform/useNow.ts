import { useSyncExternalStore } from "react";

/** 남은 시간 · 'n분 전' 은 큰 단위 하나라 30초마다면 충분하다. */
const TICK_MS = 30_000;

// 화면의 모든 글이 함께 쓰는 시계 하나
let current = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (timer === null) {
    // 가려진 채 그려진 화면이 읽어 둔 옛 시각을 보이기 시작할 때 바로잡는다
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0 || timer === null) return;
    clearInterval(timer);
    timer = null;
    // 다음에 보이는 화면의 첫 그림이 멈춘 옛 시각이 아니게 비운다
    current = 0;
  };
}

function read(): number {
  // 가려진 채 그려진 화면은 구독하지 않고 읽기만 해 비울 때가 없다. 시계가 멈춰 있는 동안 낡은 값은 버린다
  if (current === 0 || (timer === null && Date.now() - current >= TICK_MS)) current = Date.now();
  return current;
}

/** 지금 시각(ms). 보이는 화면에서만 30초마다 다시 그린다. */
export const useNow = (): number => useSyncExternalStore(subscribe, read);
