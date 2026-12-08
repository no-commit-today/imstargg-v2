"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, StateView, type TableSort } from "@/ds/components";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { DEFAULT_RANK_SORT, sortRankRows, toRankRows, type RankSortKey } from "../_lib/rankRows";
import { RankStatsTable } from "./RankStatsTable";
import { LoadingRows, StateCard, StatsFilterRow, StatsTitle, type StatsMeta } from "./StatsParts";
import { currentData, isFailed } from "@/web/queryFailed";

const FILTER_KEYS = { tier: true, patch: true } as const;
const FILTER_DEFAULTS = {};

export interface RankStatsProps {
  eventId: number;
  patches: StatsPatch[];
  /** 기본 조건의 순위형 통계. 패치가 없으면 null. */
  rank: BrawlerRankStats[] | null;
  /** 서버가 그린 시각(ms): 메타 줄의 첫 글자와 서버 값의 나이(initialDataUpdatedAt). */
  renderedAt: number;
}

/**
 * 순위형 이벤트 통계(쇼다운 등). 평균 순위 · 전투만 있고 티어 · 전체 대비 · 짝이 없다.
 * 메타 줄에는 전투 수를 쓰지 않는다: 응답에 이벤트 전체 전투 수가 없다(브롤러별 수를 더해 만들지 않는다, 데이터 공백 문서 1절).
 */
export function RankStats({ eventId, patches, rank, renderedAt }: RankStatsProps) {
  const { filter, setFilter } = useStatsFilter(FILTER_KEYS, FILTER_DEFAULTS, patches);
  const [sort, setSort] = useState<TableSort<RankSortKey>>(DEFAULT_RANK_SORT);
  const rowRef = useRef<HTMLDivElement>(null);

  const patchDate = filter.patchDate;
  const statsFilter: StatsFilter = { tier: filter.tierRange, patchDate: patchDate ?? "" };
  const isDefault = patchDate !== null && isDefaultStatsFilter(statsFilter, patches);
  const query = useQuery({
    ...statisticsQueries.brawlerRank(eventId, statsFilter),
    // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건으로 바꾸는 동안은 앞 표를 두고 aria-busy.
    initialData: isDefault ? (rank ?? undefined) : undefined,
    // ISR 쪽이 만든 뒤 오래 남았으면 서버 값도 오래됐다: 그 나이로 세어 마운트에 다시 받는다.
    initialDataUpdatedAt: renderedAt,
    placeholderData: keepPreviousData,
    enabled: patchDate !== null,
  });
  const data = currentData(query);
  const busy = query.isPlaceholderData;
  const rows = useMemo(() => (data ? sortRankRows(toRankRows(data), sort) : []), [data, sort]);

  const reset = () => {
    if (patches[0]) setFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate: patches[0].patchDate });
    rowRef.current?.querySelector<HTMLElement>(".isg-select")?.focus();
  };

  if (patchDate === null) {
    return (
      <>
        <StatsTitle />
        <StateCard>
          <StateView kind="preparing" />
        </StateCard>
      </>
    );
  }

  let body: ReactNode;
  let meta: StatsMeta | null = null;
  if (!data && isFailed(query)) {
    body = (
      <StateCard>
        <StateView
          kind="season-stats-error"
          actions={
            <Button variant="secondary" busy={query.isFetching} onClick={() => void query.refetch()}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (!data) {
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body =
      isDefault && !busy ? (
        <StateCard>
          <StateView kind="insufficient" />
        </StateCard>
      ) : (
        <StateCard>
          <StateView
            kind="stats-empty"
            actions={
              <Button variant="secondary" onClick={reset}>
                초기화
              </Button>
            }
          />
        </StateCard>
      );
  } else {
    const lastBattleAt = patches.find((p) => p.patchDate === patchDate)?.lastBattleAt;
    meta = lastBattleAt ? { battles: null, lastBattleAt } : null;
    body = (
      <>
        <RankStatsTable rows={rows} sort={sort} onSort={setSort} busy={busy} />
        <AdUnit slot={AD_SLOTS.eventDetail} />
      </>
    );
  }

  return (
    <>
      <StatsFilterRow rowRef={rowRef} filter={filter} onChange={setFilter} patches={patches} meta={meta} renderedAt={renderedAt} />
      <StatsTitle />
      {body}
    </>
  );
}
