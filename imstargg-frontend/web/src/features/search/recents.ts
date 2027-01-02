import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { brawlerQueries } from "@/domains/brawler/queries";
import { clubQueries } from "@/domains/club/queries";
import { eventQueries } from "@/domains/event/queries";
import { playerQueries } from "@/domains/player/queries";
import { isNotFound } from "@/lib/http/errors";
import type { RecentEntry, RecentType } from "@/lib/recentEntry";
import { addRecent, clearRecents, deleteRecent, updateRecent } from "@/web/recentSearchStorage";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import { emit, getServerSnapshot, getSnapshot, subscribe } from "./recentStore";

// ── 열 때 최신 값 받기 ──

type Patch = Pick<RecentEntry, "name" | "imageUrl" | "sub">;

function patchIfChanged(entry: RecentEntry, next: RecentInput): void {
  if (entry.name === next.name && entry.imageUrl === next.imageUrl && entry.sub === next.sub) return;
  const patch: Patch = { name: next.name, imageUrl: next.imageUrl, sub: next.sub };
  updateRecent(entry.type, entry.key, patch);
}

function fetchOne(qc: QueryClient, entry: RecentEntry): Promise<RecentInput> | null {
  switch (entry.type) {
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
  const brawlers = entries.filter((e) => e.type === "brawler");
  if (brawlers.length > 0) {
    qc.fetchQuery(brawlerQueries.list()).then(
      (list) => {
        const byKey = new Map(list.map((b) => [String(b.id), b]));
        for (const entry of brawlers) {
          const b = byKey.get(entry.key);
          if (b) patchIfChanged(entry, recentOf.brawler(b));
          else deleteRecent(entry.type, entry.key);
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
        deleteRecent(entry.type, entry.key);
        emit();
      },
    );
  }
}

/**
 * 최근 검색(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 · 데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절): 저장한 값으로 먼저 그린다.
 * 주소(pathname)마다 `open` 이 처음 true 가 될 때(그 쪽에서 목록을 처음 열 때) 한 번 최신 값을 받아 덮어쓴다.
 * 헤더가 레이아웃에 남아 클라이언트 이동에도 이 훅이 살아 있어서, 기억은 인스턴스가 아니라 주소에 묶는다.
 * 서버 · 수화 첫 렌더는 빈 목록이다.
 */
export function useRecentSearches(open = false): {
  entries: RecentEntry[];
  add: (entry: RecentInput) => void;
  deleteEntry: (type: RecentType, key: string) => void;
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
  const deleteEntry = useCallback((type: RecentType, key: string) => {
    deleteRecent(type, key);
    emit();
  }, []);
  const clear = useCallback(() => {
    clearRecents();
    emit();
  }, []);

  return { entries, add, deleteEntry, clear };
}
