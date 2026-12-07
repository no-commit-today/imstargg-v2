import { useCallback, useMemo, useSyncExternalStore } from "react";

export function mergeSearchParams(
  current: string,
  updates: Record<string, string | null>,
): string {
  const sp = new URLSearchParams(current);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null) sp.delete(key);
    else sp.set(key, value);
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

const listeners = new Set<() => void>();
let popstateBound = false;

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (!popstateBound && typeof window !== "undefined") {
    window.addEventListener("popstate", notify);
    popstateBound = true;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 서버 왕복 없이 현재 URL 의 쿼리스트링만 갱신한다 (Next shallow routing).
 * 정적(ISR) 상세 페이지의 필터 상태 영속화 전용 — RSC 재렌더를 유발하지 않는다.
 * location.hash 는 지키고, useShallowSearchParams 구독자에게 알린다.
 */
export function applySearchShallow(updates: Record<string, string | null>): void {
  const qs = mergeSearchParams(window.location.search, updates);
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${qs}${window.location.hash}`,
  );
  notify();
}

/**
 * 쿼리스트링을 읽고 쓰는 훅. Next 의 useSearchParams 를 쓰지 않아 ISR 주소를 동적으로 만들지 않는다.
 * 서버 · 수화 첫 렌더는 defaults, 마운트 뒤 location.search. set 은 defaults 와 같거나 null 이면 키를 지운다.
 */
export function useShallowSearchParams<K extends string>(
  defaults: Record<K, string>,
): [values: Record<K, string>, set: (updates: Partial<Record<K, string | null>>) => void] {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const defaultsKey = JSON.stringify(defaults);

  const values = useMemo(() => {
    const base = JSON.parse(defaultsKey) as Record<K, string>;
    const sp = new URLSearchParams(search);
    const out = { ...base };
    for (const key of Object.keys(base) as K[]) {
      const v = sp.get(key);
      if (v !== null) out[key] = v;
    }
    return out;
  }, [search, defaultsKey]);

  const set = useCallback(
    (updates: Partial<Record<K, string | null>>) => {
      const base = JSON.parse(defaultsKey) as Record<K, string>;
      const next: Record<string, string | null> = {};
      for (const key of Object.keys(updates) as K[]) {
        const v = updates[key];
        if (v === undefined) continue;
        next[key] = v === null || v === base[key] ? null : v;
      }
      applySearchShallow(next);
    },
    [defaultsKey],
  );

  return [values, set];
}
