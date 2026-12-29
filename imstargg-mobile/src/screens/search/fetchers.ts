import type { FetchQueryOptions, QueryClient, QueryKey } from "@tanstack/react-query";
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
/** 결과에서 플레이어와 클럽을 한 번에 받는 수. 공유 쿼리 `search` 가 받는 수와 같다. */
export const RESULT_LIMIT = 20;

/** 다시 받지 못하면 받아 둔 값을 쓴다. 보던 줄이 실패로 바뀌지 않는다. */
const orKept = <T>(client: QueryClient, key: QueryKey, received: Promise<T>): Promise<T> =>
  received.catch((error: unknown) => {
    const kept = client.getQueryData<T>(key);
    if (kept === undefined) throw error;
    return kept;
  });
const receive = <T, K extends QueryKey>(client: QueryClient, query: FetchQueryOptions<T, Error, T, K>): Promise<T> =>
  orKept(client, query.queryKey, client.fetchQuery(query));

const toPage = <T>({ content, hasNext }: SliceResponse<T>) => ({ items: content, hasNext });

/** 미리보기와 결과가 함께 쓰는 것. */
const sharedFetchers = (client: QueryClient): Omit<SearchFetchers, "players" | "clubs"> => ({
  brawlers: (q) => receive(client, brawlerQueries.search(q)),
  events: (q) => receive(client, eventQueries.search(q)),
  brawlerStats: async () => {
    const [latest] = await receive(client, statsQueries.patches());
    if (!latest) return [];
    const { items } = await receive(client, statsQueries.brawlerResult(null, { tierRange: DEFAULT_TIER_RANGE, patchDate: latest.patchDate }));
    return items;
  },
});

/** 미리보기가 부르는 것. 모두 쿼리를 거쳐, 받아 둔 것은 60초 동안 다시 묻지 않는다. */
export const previewFetchers = (client: QueryClient): SearchFetchers => ({
  ...sharedFetchers(client),
  players: (q) => receive(client, playerQueries.searchPreview(q)).then(toPage),
  clubs: (q) => receive(client, clubQueries.searchPreview(q)).then(toPage),
});

/** 결과가 부르는 것. 플레이어와 클럽은 무한 쿼리의 첫 쪽이라 더 보기가 이어 쓴다. */
export const resultFetchers = (client: QueryClient): SearchFetchers => ({
  ...sharedFetchers(client),
  players: async (q) => {
    const query = playerQueries.search(q);
    const { pages } = await orKept(client, query.queryKey, client.fetchInfiniteQuery(query));
    return toPage(pages[0]!);
  },
  clubs: async (q) => {
    const query = clubQueries.search(q);
    const { pages } = await orKept(client, query.queryKey, client.fetchInfiniteQuery(query));
    return toPage(pages[0]!);
  },
});
