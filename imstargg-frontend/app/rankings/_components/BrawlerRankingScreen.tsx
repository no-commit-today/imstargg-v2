"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select, SideColumns, TabRow } from "@/ds/components";
import { parseCountry } from "@/domains/ranking/country";
import { rankingQueries } from "@/domains/ranking/queries";
import { useShallowSearchParams } from "@/web/shallowSearch";
import type { BrawlerRankingPageData } from "../_lib/loadRankings";
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY,
  brawlerOptions,
  pickBrawlerId,
  playerRankingRow,
  rankingTableLabel,
  type RankingRowView,
} from "../_lib/rankingRows";
import { RankingResult } from "./RankingResult";
import { RankingSide } from "./RankingSide";
import { RankingTabs } from "./RankingTabs";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

const NO_ROWS: RankingRowView[] = [];

/** 주소 `country` · `brawler`(id). 빈 brawler 는 목록의 첫 브롤러다(첫 브롤러를 고르면 주소에서 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY, brawler: "" };

/**
 * 브롤러별 랭킹(`/rankings/brawlers`). 셀렉트가 둘(국가 → 브롤러)이라 탭 아래에 거르기 줄을 따로 둔다. 서버 값은 목록의 첫 브롤러 · 글로벌이고
 * 같은 키일 때만 첫 데이터다. 브롤러 상세의 '전체 랭킹' 링크가 `brawler` · `country` 를 붙여 이 주소로 온다.
 */
export function BrawlerRankingScreen({ brawlers, rankings, side, renderedAt }: BrawlerRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const brawlerId = pickBrawlerId(brawlers, params.brawler);
  const firstId = brawlers[0]?.id ?? null;
  const brawler = brawlers.find((b) => b.id === brawlerId) ?? null;
  const options = useMemo(() => brawlerOptions(brawlers), [brawlers]);

  const query = useQuery({
    ...rankingQueries.brawlers(brawlerId ?? 0, country),
    ...serverSnapshot(country === DEFAULT_COUNTRY && brawlerId === firstId ? rankings : null, renderedAt),
    placeholderData: keepPreviousData,
    enabled: brawlerId !== null,
  });
  const retry = useRetry(query);
  const data = retry.data;
  const rows = useMemo(() => data?.map(playerRankingRow), [data]);
  // 브롤러 목록이 비면 쿼리가 꺼져 있다: 국가를 바꾸면 앞 값([])이 placeholder 로 남지만 받는 것이 없어 받는 중이 아니다.
  const busy = brawlerId !== null && query.isPlaceholderData;

  return (
    <SideColumns sideLabel="다른 랭킹" side={<RankingSide side={side} country={country} busy={busy} />}>
      {/* 셀렉트가 둘이라 아래 줄에 따로 두지만, 탭은 다른 두 주소와 같은 줄 모양이라 옮겨도 자리가 그대로다. */}
      <TabRow>
        <RankingTabs current="brawlers" />
      </TabRow>
      <FilterBar>
        <Select label="국가" value={country} options={COUNTRY_OPTIONS} onValueChange={(v) => setParams({ country: v })} />
        {brawler ? (
          <Select
            label="브롤러"
            value={String(brawler.id)}
            options={options}
            onValueChange={(v) => setParams({ brawler: Number(v) === firstId ? null : v })}
          />
        ) : null}
      </FilterBar>
      <RankingResult
        // 브롤러 목록이 비면 고를 브롤러가 없다: 0건 상태.
        rows={brawlerId === null ? NO_ROWS : rows}
        retry={retry}
        busy={busy}
        label={rankingTableLabel(country, brawler?.name ?? "브롤러")}
        type="player"
        conditionKey={`${brawlerId}:${country}`}
      />
    </SideColumns>
  );
}
