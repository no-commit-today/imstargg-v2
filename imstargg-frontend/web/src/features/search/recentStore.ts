import type { RecentEntry } from "@/lib/recentEntry";
import { RECENTS_KEY, readRecents } from "@/web/recentSearchStorage";

/*
 * 최근 검색 저장소(localStorage)를 useSyncExternalStore 로 읽는 모듈 단위 구독. 같은 탭의 쓰기는 emit 으로, 다른 탭은 storage 이벤트로 알린다.
 */

// readRecents() 는 부를 때마다 새 배열이라 저장된 글자가 같으면 앞 배열을 그대로 돌려준다.

const listeners = new Set<() => void>();
const EMPTY: RecentEntry[] = [];
let cache: { raw: string | null; entries: RecentEntry[] } | null = null;

function storedRaw(): string | null {
  try {
    return window.localStorage.getItem(RECENTS_KEY);
  } catch {
    return null;
  }
}

export function getSnapshot(): RecentEntry[] {
  const raw = storedRaw();
  if (cache && cache.raw === raw) return cache.entries;
  // 처음 읽을 때 v2 를 옮겨 쓰므로 읽은 뒤의 글자로 기억한다.
  const entries = readRecents();
  cache = { raw: storedRaw(), entries };
  return entries;
}

export function getServerSnapshot(): RecentEntry[] {
  return EMPTY;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === RECENTS_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function emit(): void {
  for (const listener of listeners) listener();
}
