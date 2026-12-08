import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ROLE_LABEL_KO } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import { brawlerQueries } from "@/domains/brawler/queries";
import type { Club } from "@/domains/club/model";
import { clubQueries } from "@/domains/club/queries";
import type { BattleEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import type { Player } from "@/domains/player/model";
import { playerQueries } from "@/domains/player/queries";
import { isNotFound } from "@/lib/http/errors";
import { normalizeTag } from "@/lib/tag";
import {
  RECENTS_KEY,
  addRecent,
  clearRecents,
  readRecents,
  deleteRecent,
  updateRecent,
  type RecentEntry,
  type RecentKind,
} from "@/web/recentSearchStorage";

export type RecentInput = Omit<RecentEntry, "addedAt">;

// 저장할 보이는 값(데이터 공백 문서 2절): 이름 · 그림 · 보조 글. 랭크처럼 자주 바뀌는 값은 넣지 않는다.
export const recentOf = {
  player: (p: Player): RecentInput => {
    const tag = normalizeTag(p.tag);
    return { kind: "player", key: tag, name: p.name, imageUrl: p.iconImageUrl, sub: tag };
  },
  club: (c: Club): RecentInput => {
    const tag = normalizeTag(c.tag);
    return { kind: "club", key: tag, name: c.name, imageUrl: c.badgeImageUrl, sub: tag };
  },
  brawler: (b: Brawler): RecentInput => ({
    kind: "brawler",
    key: String(b.id),
    name: b.name,
    imageUrl: b.portraitImageUrl,
    sub: ROLE_LABEL_KO[b.role],
  }),
  /** 그림은 모드 그림(목록 줄의 모드 칸), 보조 글은 모드 이름. */
  event: (e: BattleEvent): RecentInput => ({
    kind: "event",
    key: String(e.id),
    name: e.mapName,
    imageUrl: e.mode?.iconImageUrl ?? null,
    sub: e.mode?.name ?? null,
  }),
};

// ── 저장소 구독 ──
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

function getSnapshot(): RecentEntry[] {
  const raw = storedRaw();
  if (cache && cache.raw === raw) return cache.entries;
  // 처음 읽을 때 v2 를 옮겨 쓰므로 읽은 뒤의 글자로 기억한다.
  const entries = readRecents();
  cache = { raw: storedRaw(), entries };
  return entries;
}

function getServerSnapshot(): RecentEntry[] {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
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

function emit(): void {
  for (const listener of listeners) listener();
}

// ── 열 때 최신 값 받기 ──

type Patch = Pick<RecentEntry, "name" | "imageUrl" | "sub">;

function patchIfChanged(entry: RecentEntry, next: RecentInput): void {
  if (entry.name === next.name && entry.imageUrl === next.imageUrl && entry.sub === next.sub) return;
  const patch: Patch = { name: next.name, imageUrl: next.imageUrl, sub: next.sub };
  updateRecent(entry.kind, entry.key, patch);
}

function fetchOne(qc: QueryClient, entry: RecentEntry): Promise<RecentInput> | null {
  switch (entry.kind) {
    case "player":
      return qc.fetchQuery(playerQueries.detail(entry.key)).then(recentOf.player);
    case "club":
      return qc.fetchQuery(clubQueries.detail(entry.key)).then(recentOf.club);
    case "event":
      return qc.fetchQuery(eventQueries.detail(entry.key)).then(recentOf.event);
    case "brawler":
      return null;
  }
}

/**
 * 브롤러는 모든 브롤러 목록 한 번, 플레이어 · 클럽 · 이벤트는 항목마다 한 번 받아 바뀐 것만 덮어쓴다.
 * 받기에 실패하면 그대로 두고, 404(브롤러는 목록에 없음)면 지운다. 하나 끝날 때마다 알린다.
 */
function refresh(qc: QueryClient, entries: RecentEntry[]): void {
  const brawlers = entries.filter((e) => e.kind === "brawler");
  if (brawlers.length > 0) {
    qc.fetchQuery(brawlerQueries.list()).then(
      (list) => {
        const byKey = new Map(list.map((b) => [String(b.id), b]));
        for (const entry of brawlers) {
          const b = byKey.get(entry.key);
          if (b) patchIfChanged(entry, recentOf.brawler(b));
          else deleteRecent(entry.kind, entry.key);
        }
        emit();
      },
      () => {},
    );
  }
  for (const entry of entries) {
    fetchOne(qc, entry)?.then(
      (next) => {
        patchIfChanged(entry, next);
        emit();
      },
      (e: unknown) => {
        if (!isNotFound(e)) return;
        deleteRecent(entry.kind, entry.key);
        emit();
      },
    );
  }
}

/**
 * 최근 검색(설계 5절 · 데이터 공백 문서 2절): 저장한 값으로 먼저 그린다.
 * 주소(pathname)마다 `open` 이 처음 true 가 될 때(그 쪽에서 목록을 처음 열 때) 한 번 최신 값을 받아 덮어쓴다.
 * 헤더가 레이아웃에 남아 클라이언트 이동에도 이 훅이 살아 있어서, 기억은 인스턴스가 아니라 주소에 묶는다.
 * 서버 · 수화 첫 렌더는 빈 목록이다.
 */
export function useRecentSearches(open = false): {
  entries: RecentEntry[];
  add: (entry: RecentInput) => void;
  remove: (kind: RecentKind, key: string) => void;
  clear: () => void;
} {
  const qc = useQueryClient();
  const entries = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const pathname = usePathname();
  // 마지막으로 재검증한 주소. 아직 없으면 null(주소가 없는 자리의 pathname null 과 구별한다).
  const refreshedAt = useRef<{ pathname: string | null } | null>(null);

  useEffect(() => {
    if (!open || refreshedAt.current?.pathname === pathname) return;
    refreshedAt.current = { pathname };
    refresh(qc, getSnapshot());
  }, [open, pathname, qc]);

  const add = useCallback((entry: RecentInput) => {
    addRecent(entry);
    emit();
  }, []);
  const remove = useCallback((kind: RecentKind, key: string) => {
    deleteRecent(kind, key);
    emit();
  }, []);
  const clear = useCallback(() => {
    clearRecents();
    emit();
  }, []);

  return { entries, add, remove, clear };
}
