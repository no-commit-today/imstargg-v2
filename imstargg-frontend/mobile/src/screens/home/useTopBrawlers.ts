import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { brawlerQueries } from "@/domains/brawler/queries";
import { topBrawlers, type TopBrawler } from "@/domains/statistics/brawlerRows";
import { statsQueries, toStatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { TOP_COUNT } from "./TopBrawlers";

/** 이번 패치 티어 상위. 브롤러 목록을 처음 열었을 때와 같은 조건 · 차례다. 패치가 없으면 통계를 부르지 않고 빈 목록이다. */
export function useTopBrawlers(): { data: TopBrawler[] | undefined; isError: boolean } {
  const brawlers = useQuery(brawlerQueries.list());
  const patches = useQuery(statsQueries.patches());
  const patchDate = patches.data?.[0]?.patchDate ?? null;
  const stats = useQuery({
    ...statsQueries.brawlerResult(null, toStatsFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate })),
    // 새 패치가 등록되면 그 통계가 올 때까지 앞 패치의 카드를 둔다
    placeholderData: keepPreviousData,
  });
  const tops = brawlers.data && stats.data && topBrawlers(brawlers.data, stats.data.items, TOP_COUNT);
  return {
    data: patches.data?.length === 0 ? [] : tops,
    // 값이 있는 것을 다시 받다 실패한 것은 치지 않는다
    isError: brawlers.isLoadingError || patches.isLoadingError || stats.isLoadingError,
  };
}
