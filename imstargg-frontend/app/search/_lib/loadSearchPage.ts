import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler } from "@/domains/brawler/model";
import { clubApi } from "@/domains/club/api";
import { toClub } from "@/domains/club/model";
import { eventApi } from "@/domains/event/api";
import { toBattleEvent } from "@/domains/event/model";
import { playerApi } from "@/domains/player/api";
import { toPlayer } from "@/domains/player/model";
import { statisticsApi } from "@/domains/statistics/api";
import { toBrawlerResultStatistics } from "@/domains/statistics/model";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { runSearch, type SearchFetchers, type SearchView } from "@/features/search/runSearch";
import { CACHE_SECONDS } from "@/lib/cache";
import { SEARCH_PAGE_SIZE } from "./searchRows";

/** 주소의 q(여럿이면 첫 값)를 앞뒤 공백 없이. 없으면 빈 글자. */
export function searchQueryOf(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? "").trim();
}

/**
 * 서버 fetchers: 검색 넷은 요청 때마다 새로(`no-store`, 갱신으로 바뀌는 플레이어 · 클럽이 섞인다),
 * 브롤러 행의 1인 통계(트로피 1,000+ · 최신 패치 · 전체 이벤트)는 통계라 60초 캐시.
 */
function serverFetchers(): SearchFetchers {
  const fresh = { cache: "no-store" } as const;
  const short = { next: { revalidate: CACHE_SECONDS.SHORT } };
  return {
    players: (q, limit) =>
      playerApi.search(q, 0, limit, fresh).then((r) => ({ items: r.content.map(toPlayer), hasNext: r.hasNext })),
    clubs: (q, limit) =>
      clubApi.search(q, 0, limit, fresh).then((r) => ({ items: r.content.map(toClub), hasNext: r.hasNext })),
    brawlers: (q) => brawlerApi.search(q, fresh).then((r) => r.content.map(toBrawler)),
    events: (q) => eventApi.search(q, fresh).then((r) => r.content.map(toBattleEvent)),
    brawlerStats: async () => {
      const patches = await statisticsApi.patches(short);
      const latest = patches.content[0]?.patchDate;
      if (latest === undefined) return [];
      const dto = await statisticsApi.brawlerResult({ tierRange: DEFAULT_TIER_RANGE, patchDate: latest }, short);
      return toBrawlerResultStatistics(dto).items;
    },
  };
}

/**
 * `/search?q=` 첫 데이터: `runSearch(q, 서버 fetchers, 20)`(검색 넷 `allSettled`, 한 묶음 실패는 그 묶음만 오류).
 * 빈 검색어는 부르지 않는다(검색 화면만 보인다).
 */
export async function loadSearchPage(q: string): Promise<SearchView | null> {
  const query = q.trim();
  if (query === "") return null;
  return runSearch(query, serverFetchers(), SEARCH_PAGE_SIZE);
}
