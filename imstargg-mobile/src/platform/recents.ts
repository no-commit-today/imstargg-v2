import {
  parseRecentEntries,
  withoutRecentEntry,
  withRecentEntry,
  withRecentPatch,
  type RecentEntry,
  type RecentType,
} from "@/lib/recentEntry";
import { readStored, writeStored } from "./storage";

const NAME = "search-recents.v1.json";

const listeners = new Set<() => void>();
// 메모리의 목록이 원본이고 파일은 사본이다. 쓰지 못하는 기기에서도 켜 둔 동안은 남는다
let entries: RecentEntry[] | null = null;

function read(): RecentEntry[] {
  // 쓰다 꺼져 잘린 파일은 빈 목록으로 시작한다
  entries ??= parseRecentEntries(readStored(NAME) ?? "[]") ?? [];
  return entries;
}

function write(next: RecentEntry[]): void {
  entries = next;
  writeStored(NAME, JSON.stringify(next));
  listeners.forEach((notify) => notify());
}

/** 최근 검색. 바뀌기 전까지 같은 배열이다. */
export const getRecents = (): readonly RecentEntry[] => read();

export function subscribeRecents(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function addRecent(entry: Omit<RecentEntry, "addedAt">): void {
  write(withRecentEntry(read(), entry, Date.now()));
}

/** 이미 있는 항목만 고친다. 상세 화면은 최근 검색에 없는 것을 여는 때가 더 많아, 없으면 쓰지도 알리지도 않는다. */
export function updateRecent(
  type: RecentType,
  key: string,
  patch: Partial<Pick<RecentEntry, "name" | "imageUrl" | "sub">>,
): void {
  const list = read();
  const patched = withRecentPatch(list, type, key, patch);
  if (patched !== list) write(patched);
}

export function deleteRecent(type: RecentType, key: string): void {
  write(withoutRecentEntry(read(), type, key));
}

export function clearRecents(): void {
  write([]);
}
