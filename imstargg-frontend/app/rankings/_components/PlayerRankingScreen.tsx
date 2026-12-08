"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select } from "@/ds/components";
import { parseCountry } from "@/domains/ranking/country";
import { rankingQueries } from "@/domains/ranking/queries";
import { useShallowSearchParams } from "@/web/shallowSearch";
import type { PlayerRankingPageData } from "../_lib/loadRankings";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, playerRankingRow, rankingTableLabel } from "../_lib/rankingRows";
import { RankingResult } from "./RankingResult";
import { currentData, isFailed } from "@/web/queryFailed";

/** 주소 `country`(글로벌이면 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY };

/**
 * 플레이어 랭킹(`/rankings`, 보드 RankingDesktop · RankingMobile)의 거르기 줄과 표. 국가는 주소(shallow) + 쿼리로 바꾸고,
 * 서버 값(글로벌)은 같은 키일 때만 첫 데이터다. 바꾸는 동안은 앞 표를 두고 aria-busy.
 */
export function PlayerRankingScreen({ rankings }: PlayerRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const query = useQuery({
    ...rankingQueries.players(country),
    initialData: country === DEFAULT_COUNTRY ? rankings : undefined,
    placeholderData: keepPreviousData,
  });
  const data = currentData(query);
  const rows = useMemo(() => data?.map(playerRankingRow), [data]);

  return (
    <>
      <FilterBar>
        <Select label="국가" value={country} options={COUNTRY_OPTIONS} onValueChange={(v) => setParams({ country: v })} />
      </FilterBar>
      <RankingResult
        rows={rows}
        isError={isFailed(query)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        busy={query.isPlaceholderData}
        label={rankingTableLabel(country, "플레이어")}
        nameHeader="플레이어"
        conditionKey={country}
      />
    </>
  );
}
