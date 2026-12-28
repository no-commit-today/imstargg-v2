"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, StateView } from "@/ds/components";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, toStatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { DEFAULT_RANK_SORT, sortRankRows, toRankRows, type RankSortKey } from "@/domains/statistics/rankRows";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import type { TableSort } from "@/lib/sort";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { MapHero, type MapHeroEvent, type MapHeroMeta } from "./MapHero";
import { RankStatsTable } from "./RankStatsTable";
import { LoadingRows, StateCard, StatsTitle } from "./StatsParts";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

const FILTER_KEYS = { tier: true, patch: true } as const;
const FILTER_DEFAULTS = {};

export interface RankStatsProps {
  /** 머리의 값. `renderedAt` 은 서버 값의 나이(initialDataUpdatedAt)이기도 하다. */
  hero: MapHeroEvent;
  patches: StatsPatch[];
  /** 기본 조건의 순위형 통계. 패치가 없으면 null. */
  rank: BrawlerRankStats[] | null;
}

/**
 * 순위형 이벤트(쇼다운 등)의 머리와 통계. 평균 순위 · 전투만 있고 티어 · 전체 대비가 없어 머리에도 브롤러 셋이 없다.
 * 머리에 전투 수를 쓰지 않는다: 응답에 이벤트 전체 전투 수가 없다(브롤러별 수를 더해 만들지 않는다, 데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절).
 */
export function RankStats({ hero, patches, rank }: RankStatsProps) {
  const { filter, setFilter } = useStatsFilter(FILTER_KEYS, FILTER_DEFAULTS, patches);
  const [sort, setSort] = useState<TableSort<RankSortKey>>(DEFAULT_RANK_SORT);
  const tierRef = useRef<HTMLButtonElement>(null);

  const patchDate = filter.patchDate;
  const statsFilter = toStatsFilter(filter);
  const isDefault = isDefaultStatsFilter(statsFilter, patches);
  const query = useQuery({
    ...statsQueries.brawlerRank(hero.event.id, statsFilter),
    // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건으로 바꾸는 동안은 앞 표를 두고 aria-busy.
    ...serverSnapshot(isDefault ? rank : null, hero.renderedAt),
    placeholderData: keepPreviousData,
  });
  const retry = useRetry(query);
  const data = retry.data;
  const busy = query.isPlaceholderData;
  const rows = useMemo(() => (data ? sortRankRows(toRankRows(data), sort) : []), [data, sort]);

  // 보이는 데이터의 조건. 앞 표를 두고 받는 동안(placeholder)은 마지막으로 받은 조건이고, 머리의 갱신 시각은 요청 중인 조건이 아니라
  // 이것으로 그린다(표와 같은 조건). 앞 렌더의 값을 기억하는 상태 조정이라 렌더 중에 바꾼다(ResultStats 와 같은 방식).
  const [shownFilter, setShownFilter] = useState(statsFilter);
  if (query.data !== undefined && !query.isPlaceholderData && !sameStatsFilter(shownFilter, statsFilter)) {
    setShownFilter(statsFilter);
  }

  const reset = () => {
    if (patches[0]) setFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate: patches[0].patchDate });
    tierRef.current?.focus();
  };

  if (patchDate === null) {
    return (
      <>
        <MapHero {...hero} tracked />
        <StatsTitle />
        <StateCard>
          <StateView type="preparing" />
        </StateCard>
      </>
    );
  }

  let body: ReactNode;
  let meta: MapHeroMeta | null = null;
  if (!data && retry.failed) {
    body = (
      <StateCard>
        <StateView
          type="season-stats-error"
          actions={
            <Button variant="secondary" busy={retry.retrying} onClick={retry.retry}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (!data || (busy && rows.length === 0)) {
    // 앞 결과가 0행이어도 받는 동안은 받는 중이다: 빈 화면은 새 결과가 0행으로 확정됐을 때만.
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body =
      isDefault ? (
        <StateCard>
          <StateView type="insufficient" />
        </StateCard>
      ) : (
        <StateCard>
          <StateView
            type="stats-empty"
            actions={
              <Button variant="secondary" onClick={reset}>
                초기화
              </Button>
            }
          />
        </StateCard>
      );
  } else {
    const lastBattleAt = patches.find((p) => p.patchDate === shownFilter?.patchDate)?.lastBattleAt;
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
      <MapHero {...hero} tracked meta={meta} />
      <StatsFilterBar tierRef={tierRef} filter={filter} onChange={setFilter} patches={patches} />
      <StatsTitle titleRef={retry.focusRef} />
      {body}
    </>
  );
}
