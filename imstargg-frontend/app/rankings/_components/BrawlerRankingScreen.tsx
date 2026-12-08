"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilterBar, Select } from "@/ds/components";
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
import { currentData, isFailed } from "@/web/queryFailed";

const NO_ROWS: RankingRowView[] = [];

/** 주소 `country` · `brawler`(id). 빈 brawler 는 목록의 첫 브롤러다(첫 브롤러를 고르면 주소에서 뺀다). */
const DEFAULTS = { country: DEFAULT_COUNTRY, brawler: "" };

/**
 * 브롤러별 랭킹(`/rankings/brawlers`). 셀렉트는 국가 → 브롤러 차례(조사 4.1-2). 서버 값은 목록의 첫 브롤러 · 글로벌이고
 * 같은 키일 때만 첫 데이터다. 브롤러 상세의 '전체 랭킹' 링크가 `brawler` · `country` 를 붙여 이 주소로 온다.
 */
export function BrawlerRankingScreen({ brawlers, rankings }: BrawlerRankingPageData) {
  const [params, setParams] = useShallowSearchParams(DEFAULTS);
  const country = parseCountry(params.country);
  const brawlerId = pickBrawlerId(brawlers, params.brawler);
  const firstId = brawlers[0]?.id ?? null;
  const brawler = brawlers.find((b) => b.id === brawlerId) ?? null;
  const options = useMemo(() => brawlerOptions(brawlers), [brawlers]);

  const query = useQuery({
    ...rankingQueries.brawlers(brawlerId ?? 0, country),
    initialData: country === DEFAULT_COUNTRY && brawlerId === firstId ? rankings : undefined,
    placeholderData: keepPreviousData,
    enabled: brawlerId !== null,
  });
  const data = currentData(query);
  const rows = useMemo(() => data?.map(playerRankingRow), [data]);

  return (
    <>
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
        isError={isFailed(query)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        // 브롤러 목록이 비면 쿼리가 꺼져 있다: 국가를 바꾸면 앞 값([])이 placeholder 로 남지만 받는 것이 없어 받는 중이 아니다.
        busy={brawlerId !== null && query.isPlaceholderData}
        label={rankingTableLabel(country, brawler?.name ?? "브롤러")}
        nameHeader="플레이어"
        conditionKey={`${brawlerId}:${country}`}
      />
    </>
  );
}
