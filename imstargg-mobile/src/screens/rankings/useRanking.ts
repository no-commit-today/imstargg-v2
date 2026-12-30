import { useQuery, type QueryFunction, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import type { Brawler } from "@/domains/brawler/model";
import { brawlerQueries } from "@/domains/brawler/queries";
import type { Country } from "@/domains/ranking/country";
import type { BrawlerRanking, ClubRanking, PlayerRanking } from "@/domains/ranking/model";
import { rankingQueries } from "@/domains/ranking/queries";
import { useRetry, type Retry } from "~/platform/useRetry";

/** queryKeys.ranking 의 둘째 자리와 같다. */
export type RankingTab = "players" | "clubs" | "brawlers";
export type Ranking = PlayerRanking | BrawlerRanking | ClubRanking;

export interface ShownRanking {
  /** 받는 중이면 undefined, 비었으면 셀렉트가 없다. */
  brawlers: readonly Brawler[] | undefined;
  brawler: Brawler | null;
  /** 보이는 줄. 다른 조건을 받는 동안에는 앞 조건의 것이다. 받는 중이거나 받지 못했으면 undefined. */
  rankings: readonly Ranking[] | undefined;
  /** 다른 조건을 받는 동안 앞 조건의 줄을 보인다. */
  busy: boolean;
  /** 받지 못한 조회. 브롤러 목록일 수도 있다. */
  failure: Retry<unknown> | null;
}

function queryOf(tab: RankingTab, country: Country, brawlerId: number) {
  if (tab === "players") return rankingQueries.players(country);
  return tab === "clubs" ? rankingQueries.clubs(country) : rankingQueries.brawlers(brawlerId, country);
}

/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

/** 고른 조건의 랭킹. `wanted` 가 목록에 없으면 첫 브롤러다. `everShown` 은 이 화면이 무엇이든 한 번 받았는가. */
export function useRanking(tab: RankingTab, country: Country, wanted: number | null): ShownRanking & { everShown: boolean } {
  const brawlers = useRetry(useQuery({ ...brawlerQueries.list(), enabled: tab === "brawlers" }));
  const brawler = brawlers.data?.find(({ id }) => id === wanted) ?? brawlers.data?.[0] ?? null;
  const needsBrawler = tab === "brawlers" && !brawler;

  const { queryKey, queryFn } = queryOf(tab, country, brawler?.id ?? 0);
  const query = useQuery({
    queryKey: queryKey as QueryKey,
    // 세 모양을 한 훅으로 부르려고 여기서만 넓힌다
    queryFn: queryFn as QueryFunction<Ranking[]>,
    enabled: !needsBrawler,
    // 다른 탭의 줄은 앞 표로 두지 않는다
    placeholderData: (previous: Ranking[] | undefined, from: { queryKey: QueryKey } | undefined) => (from?.queryKey[1] === tab ? previous : undefined),
  });
  const ranking = useRetry(query);

  // 고를 브롤러가 없으면 랭킹을 부르지 않는다. 부르지 않은 조회는 연결이 끊길 때 연결 없음이 되므로 브롤러 목록만 본다
  const asked = needsBrawler ? brawlers : ranking;
  const failure = asked.offline || asked.failed ? asked : null;
  const rankings = needsBrawler ? brawlers.data && NONE : ranking.data;

  const [everShown, setEverShown] = useState(false);
  if (rankings && !everShown) setEverShown(true);

  return {
    brawlers: brawlers.data,
    brawler,
    rankings,
    busy: !needsBrawler && rankings !== undefined && query.isPlaceholderData,
    failure,
    everShown,
  };
}
