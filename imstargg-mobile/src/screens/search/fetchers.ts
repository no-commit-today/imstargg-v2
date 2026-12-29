import type { QueryClient } from "@tanstack/react-query";
import { brawlerQueries } from "@/domains/brawler/queries";
import { clubQueries } from "@/domains/club/queries";
import { eventQueries } from "@/domains/event/queries";
import { playerQueries } from "@/domains/player/queries";
import { statsQueries } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import type { SearchFetchers } from "@/features/search/runSearch";
import type { SliceResponse } from "@/lib/http/types";

/** 미리보기의 묶음마다 보이는 줄 수. 공유 쿼리 `searchPreview` 가 받는 수와 같다. */
export const PREVIEW_LIMIT = 5;

const toPage = <T>({ content, hasNext }: SliceResponse<T>) => ({ items: content, hasNext });

/** 미리보기가 부르는 것. 모두 쿼리를 거쳐, 받아 둔 것은 60초 동안 다시 묻지 않는다. */
export const previewFetchers = (client: QueryClient): SearchFetchers => ({
  players: (q) => client.fetchQuery(playerQueries.searchPreview(q)).then(toPage),
  clubs: (q) => client.fetchQuery(clubQueries.searchPreview(q)).then(toPage),
  brawlers: (q) => client.fetchQuery(brawlerQueries.search(q)),
  events: (q) => client.fetchQuery(eventQueries.search(q)),
  brawlerStats: async () => {
    const [latest] = await client.fetchQuery(statsQueries.patches());
    if (!latest) return [];
    const { items } = await client.fetchQuery(statsQueries.brawlerResult(null, { tierRange: DEFAULT_TIER_RANGE, patchDate: latest.patchDate }));
    return items;
  },
});
