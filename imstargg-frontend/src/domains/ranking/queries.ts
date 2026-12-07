import { queryOptions, useQuery } from "@tanstack/react-query";
import { rankingApi } from "@/domains/ranking/api";
import { toBrawlerRanking, toClubRanking, toPlayerRanking } from "@/domains/ranking/model";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";

export const rankingQueries = {
  players: (country: string) =>
    queryOptions({
      queryKey: queryKeys.ranking.players(country),
      queryFn: ({ signal }) =>
        rankingApi.players(country, { signal }).then((r) => r.content.map(toPlayerRanking)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  clubs: (country: string) =>
    queryOptions({
      queryKey: queryKeys.ranking.clubs(country),
      queryFn: ({ signal }) =>
        rankingApi.clubs(country, { signal }).then((r) => r.content.map(toClubRanking)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
  brawlers: (brawlerId: number, country: string) =>
    queryOptions({
      queryKey: queryKeys.ranking.brawlers(brawlerId, country),
      queryFn: ({ signal }) =>
        rankingApi
          .brawlers(brawlerId, country, { signal })
          .then((r) => r.content.map(toBrawlerRanking)),
      staleTime: QUERY_STALE_TIME.SHORT,
    }),
};

export function useBrawlerRanking(brawlerId: number, country: string) {
  return useQuery(rankingQueries.brawlers(brawlerId, country));
}
