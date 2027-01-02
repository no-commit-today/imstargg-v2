"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select, SideColumns, TabRow } from "@/ds/components";
import { parseCountry } from "@/domains/ranking/country";
import { rankingQueries } from "@/domains/ranking/queries";
import { useShallowSearchParams } from "@/web/shallowSearch";
import type { PlayerRankingPageData } from "../_lib/loadRankings";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, playerRankingRow, rankingTableLabel } from "../_lib/rankingRows";
import { RankingResult } from "./RankingResult";
import { RankingSide } from "./RankingSide";
import { RankingTabs } from "./RankingTabs";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

/** 주소 `country`(글로벌이면 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY };

/**
 * 플레이어 랭킹(`/rankings`, 보드 RankingDesktop · RankingMobile)의 탭 · 국가 · 표와 옆 칸. 국가는 주소(shallow) + 쿼리로 바꾸고,
 * 서버 값(글로벌)은 같은 키일 때만 첫 데이터다. 바꾸는 동안은 앞 표를 두고 aria-busy.
 */
export function PlayerRankingScreen({ rankings, side, renderedAt }: PlayerRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const query = useQuery({
    ...rankingQueries.players(country),
    ...serverSnapshot(country === DEFAULT_COUNTRY ? rankings : null, renderedAt),
    placeholderData: keepPreviousData,
  });
  const retry = useRetry(query);
  const data = retry.data;
  const rows = useMemo(() => data?.map(playerRankingRow), [data]);

  return (
    <SideColumns sideLabel="다른 랭킹" side={<RankingSide side={side} country={country} busy={query.isPlaceholderData} />}>
      <TabRow>
        <RankingTabs current="players" />
        <FilterBar>
          <Select label="국가" value={country} options={COUNTRY_OPTIONS} onValueChange={(v) => setParams({ country: v })} />
        </FilterBar>
      </TabRow>
      <RankingResult
        rows={rows}
        retry={retry}
        busy={query.isPlaceholderData}
        label={rankingTableLabel(country, "플레이어")}
        type="player"
        conditionKey={country}
      />
    </SideColumns>
  );
}
