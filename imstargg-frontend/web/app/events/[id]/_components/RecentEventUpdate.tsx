"use client";

import { useEffect } from "react";
import type { BattleEvent } from "@/domains/event/model";
import { recentOf } from "@/features/search/recentOf";
import { updateRecent } from "@/web/recentSearchStorage";

/**
 * 최근 검색에 이 이벤트가 있으면 이 화면이 받은 값으로 덮어쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '최근 검색'). 목록에 없으면 더하지 않는다.
 * 값은 검색 드롭다운이 쓰고 열 때 다시 받아 덮는 것과 같은 대응(`recentOf.event`: 맵 이름 · 모드 그림 · 모드 이름)이다 —
 * 드롭다운은 그림 칸을 모드 작은 칸으로 그린다. 그리는 것은 없다.
 */
export function RecentEventUpdate({ event }: { event: BattleEvent }) {
  useEffect(() => {
    const entry = recentOf.event(event);
    updateRecent(entry.type, entry.key, { name: entry.name, imageUrl: entry.imageUrl, sub: entry.sub });
  }, [event]);
  return null;
}
