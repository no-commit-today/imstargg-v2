"use client";

import { useEffect } from "react";
import type { Brawler } from "@/domains/brawler/model";
import { recentOf } from "@/features/search/recentOf";
import { updateRecent } from "@/web/recentSearchStorage";

/**
 * 최근 검색에 이 브롤러가 있으면 이 화면이 받은 값(이름 · 초상 · 역할)으로 덮어쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '최근 검색').
 * 목록에 없으면 더하지 않는다(`updateRecent`). 그리는 것은 없다.
 */
export function RecentBrawlerUpdate({ brawler }: { brawler: Brawler }) {
  useEffect(() => {
    const entry = recentOf.brawler(brawler);
    updateRecent(entry.type, entry.key, { name: entry.name, imageUrl: entry.imageUrl, sub: entry.sub });
  }, [brawler]);
  return null;
}
