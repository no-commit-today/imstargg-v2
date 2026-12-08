"use client";

import { useEffect } from "react";
import { normalizeTag } from "@/lib/tag";
import { updateRecent } from "@/web/recentSearchStorage";

/**
 * 최근 검색에 이 플레이어가 있으면 이 화면이 받은 이름 · 아이콘으로 덮어쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '최근 검색'). 목록에 없으면 더하지 않고,
 * 보조 글(태그)은 그대로다. 그리는 것은 없다.
 */
export function RecentPlayerUpdate({ tag, name, imageUrl }: { tag: string; name: string; imageUrl: string | null }) {
  useEffect(() => {
    updateRecent("player", normalizeTag(tag), { name, imageUrl });
  }, [tag, name, imageUrl]);
  return null;
}
