import { useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { brawlerQueries } from "@/domains/brawler/queries";
import { clubQueries } from "@/domains/club/queries";
import { eventQueries } from "@/domains/event/queries";
import { playerQueries } from "@/domains/player/queries";
import { statsQueries } from "@/domains/statistics/queries";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import { useDebouncedValue } from "@/web/useDebouncedValue";
import { runSearch, type SearchFetchers, type SearchView } from "@/features/search/runSearch";

/** 드롭다운 묶음마다 보이는 줄 수. 플레이어 · 클럽 미리보기 쿼리(`searchPreview`, 키 `search(q, 5)`)와 같다. */
export const PREVIEW_LIMIT = 5;
const DEBOUNCE_MS = 200;
/** 브롤러 행의 티어 · 승률: 트로피 1,000+ · 최신 패치 · 전체 이벤트(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
const STATS_TIER: StatsTierRange = "TROPHY_1000_PLUS";

/** 클라이언트 fetchers: 모두 queryClient.fetchQuery(<domain>Queries…) 를 거쳐 캐시 · 중복 제거를 쓴다. */
function clientFetchers(qc: QueryClient): SearchFetchers {
  return {
    players: (q) =>
      qc.fetchQuery(playerQueries.searchPreview(q)).then((r) => ({ items: r.content, hasNext: r.hasNext })),
    clubs: (q) =>
      qc.fetchQuery(clubQueries.searchPreview(q)).then((r) => ({ items: r.content, hasNext: r.hasNext })),
    brawlers: (q) => qc.fetchQuery(brawlerQueries.search(q)),
    events: (q) => qc.fetchQuery(eventQueries.search(q)),
    brawlerStats: async () => {
      const patches = await qc.fetchQuery(statsQueries.patches());
      if (patches.length === 0) return [];
      const stats = await qc.fetchQuery(
        statsQueries.brawlerResult(null, { tierRange: STATS_TIER, patchDate: patches[0].patchDate }),
      );
      return stats.items;
    },
  };
}

/**
 * 드롭다운 미리보기: 입력이 200ms 멈춘 뒤 검색 넷을 묶음마다 5건으로 부른다.
 * 지금 칸의 검색어(앞뒤 공백 뺀 값)와 그 디바운스 값이 모두 결과의 검색어와 같을 때만 결과를 돌려준다:
 * 기다리는 동안(디바운스 · 응답 전)은 undefined 라 앞 검색어의 결과가 새 검색어 아래에 비치지 않는다.
 * 검색어가 비어도 undefined(최근 검색을 보인다). 뒤늦게 온 앞 응답은 버린다.
 */
export function useSearchPreview(q: string): SearchView | undefined {
  const qc = useQueryClient();
  const query = q.trim();
  const debounced = useDebouncedValue(query, DEBOUNCE_MS);
  const [view, setView] = useState<SearchView | undefined>(undefined);

  useEffect(() => {
    if (debounced === "") return;
    let current = true;
    runSearch(debounced, clientFetchers(qc), PREVIEW_LIMIT).then(
      (next) => {
        if (current) setView(next);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [debounced, qc]);

  return query !== "" && view?.query === debounced && debounced === query ? view : undefined;
}
