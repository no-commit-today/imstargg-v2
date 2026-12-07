import { queryOptions, useQuery } from "@tanstack/react-query";
import { seasonApi } from "@/domains/season/api";
import { toBrawlPassSeason, toRankedSeason } from "@/domains/season/model";
import { queryKeys } from "@/domains/queryKeys";

export const seasonQueries = {
  brawlPass: () =>
    queryOptions({
      queryKey: queryKeys.season.brawlPass(),
      queryFn: ({ signal }) => seasonApi.brawlPass({ signal }).then((r) => r.content.map(toBrawlPassSeason)),
      staleTime: Infinity,
    }),
  ranked: () =>
    queryOptions({
      queryKey: queryKeys.season.ranked(),
      queryFn: ({ signal }) => seasonApi.ranked({ signal }).then((r) => r.content.map(toRankedSeason)),
      staleTime: Infinity,
    }),
};

export function useBrawlPassSeasons() {
  return useQuery(seasonQueries.brawlPass());
}

export function useRankedSeasons() {
  return useQuery(seasonQueries.ranked());
}
