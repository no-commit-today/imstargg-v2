"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select } from "@/ds/components";
import { parseCountry } from "@/domains/ranking/country";
import { rankingQueries } from "@/domains/ranking/queries";
import { useShallowSearchParams } from "@/web/shallowSearch";
import type { ClubRankingPageData } from "../_lib/loadRankings";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, clubRankingRow, rankingTableLabel } from "../_lib/rankingRows";
import { RankingResult } from "./RankingResult";
import { currentData, isFailed } from "@/web/queryFailed";

/** 주소 `country`(글로벌이면 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY };

/**
 * 클럽 랭킹(`/rankings/clubs`). 보드는 플레이어 탭만 그렸고, 클럽 탭은 같은 표에 이름 열 '클럽' · 배지 · 작은 줄 태그와 멤버 수
 * (DataTable 의 클럽 줄 예)다. 국가 전환은 플레이어 탭과 같다.
 */
export function ClubRankingScreen({ rankings }: ClubRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const query = useQuery({
    ...rankingQueries.clubs(country),
    initialData: country === DEFAULT_COUNTRY ? rankings : undefined,
    placeholderData: keepPreviousData,
  });
  const data = currentData(query);
  const rows = useMemo(() => data?.map(clubRankingRow), [data]);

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
        label={rankingTableLabel(country, "클럽")}
        nameHeader="클럽"
        conditionKey={country}
      />
    </>
  );
}
