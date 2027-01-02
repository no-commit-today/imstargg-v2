"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select, SideColumns, TabRow } from "@/ds/components";
import { parseCountry } from "@/domains/ranking/country";
import { rankingQueries } from "@/domains/ranking/queries";
import { useShallowSearchParams } from "@/web/shallowSearch";
import type { ClubRankingPageData } from "../_lib/loadRankings";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, clubRankingRow, rankingTableLabel } from "../_lib/rankingRows";
import { RankingResult } from "./RankingResult";
import { RankingSide } from "./RankingSide";
import { RankingTabs } from "./RankingTabs";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

/** 주소 `country`(글로벌이면 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY };

/**
 * 클럽 랭킹(`/rankings/clubs`). 보드는 플레이어 탭만 그렸고, 클럽 탭은 같은 표에 배지 · 작은 줄 태그와 멤버 수이고 클럽 열이 없다
 * (DataTable README). 국가 전환은 플레이어 탭과 같다.
 */
export function ClubRankingScreen({ rankings, side, renderedAt }: ClubRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const query = useQuery({
    ...rankingQueries.clubs(country),
    ...serverSnapshot(country === DEFAULT_COUNTRY ? rankings : null, renderedAt),
    placeholderData: keepPreviousData,
  });
  const retry = useRetry(query);
  const data = retry.data;
  const rows = useMemo(() => data?.map(clubRankingRow), [data]);

  return (
    <SideColumns sideLabel="다른 랭킹" side={<RankingSide side={side} country={country} busy={query.isPlaceholderData} />}>
      <TabRow>
        <RankingTabs current="clubs" />
        <FilterBar>
          <Select label="국가" value={country} options={COUNTRY_OPTIONS} onValueChange={(v) => setParams({ country: v })} />
        </FilterBar>
      </TabRow>
      <RankingResult
        rows={rows}
        retry={retry}
        busy={query.isPlaceholderData}
        label={rankingTableLabel(country, "클럽")}
        type="club"
        conditionKey={country}
      />
    </SideColumns>
  );
}
