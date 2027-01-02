"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, StateView } from "@/ds/components";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, toStatsFilter, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import {
  DEFAULT_RESULT_SORT,
  highestDiffRows,
  joinResultRows,
  sortResultRows,
  visibleResultSort,
  type ResultSortKey,
} from "@/domains/statistics/resultRows";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { formatNumber } from "@/lib/format";
import type { TableSort } from "@/lib/sort";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { hasBanRate } from "@/domains/statistics/banRate";
import { toResultRowView, type ResultRowView } from "../_lib/resultRows";
import { MapHero, type MapHeroEvent, type MapHeroMeta } from "./MapHero";
import { ResultStatsTable } from "./ResultStatsTable";
import { LoadingRows, StateCard, StatsTitle } from "./StatsParts";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

const FILTER_KEYS = { tier: true, patch: true } as const;
const FILTER_DEFAULTS = {};

/** 지금 보이는 표의 조건과 그 조건의 두 통계(이벤트 · 모든 이벤트). 늘 같은 조건끼리다. */
interface ShownPair {
  filter: StatsFilter;
  event: BrawlerResultStats;
  overall: BrawlerResultStats;
}

export interface ResultStatsProps {
  /** 머리의 값. `renderedAt` 은 서버 값의 나이(initialDataUpdatedAt)이기도 하다. */
  hero: MapHeroEvent;
  patches: StatsPatch[];
  /** 기본 조건(트로피 1,000+ · 최신 패치)의 이벤트 1인 통계 · 모든 이벤트 1인 통계. 패치가 없으면 null. */
  event: BrawlerResultStats | null;
  overall: BrawlerResultStats | null;
}

/**
 * 결과형 이벤트의 머리와 통계(필터 · 제목 · 표 또는 상태 · 광고). 티어 · 패치는 주소(`tier` · `patch`) + 쿼리로 바꾼다.
 * '전체 대비 %p' 는 이 이벤트와 모든 이벤트의 1인 통계를 같은 조건으로 잇는다. 두 쿼리가 따로 오므로 둘 다 새 조건 값이
 * 올 때까지 앞 조건의 짝을 그대로 보이고(aria-busy) 한 번에 바꾼다 — 다른 조건끼리 이은 %p 를 그리지 않는다. 머리의 전투 수 · 갱신 시각 · 셋도 이 짝의 값이라 표와 함께 바뀐다.
 */
export function ResultStats({ hero, patches, event, overall }: ResultStatsProps) {
  const { renderedAt } = hero;
  const { filter, setFilter } = useStatsFilter(FILTER_KEYS, FILTER_DEFAULTS, patches);
  const [sort, setSort] = useState<TableSort<ResultSortKey>>(DEFAULT_RESULT_SORT);
  const tierRef = useRef<HTMLButtonElement>(null);

  const patchDate = filter.patchDate;
  const statsFilter = toStatsFilter(filter);
  const isDefault = isDefaultStatsFilter(statsFilter, patches);
  // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건의 앞 값은 쿼리가 아니라 아래 짝(shown)이 지킨다.
  const eventQuery = useQuery({
    ...statsQueries.brawlerResult(hero.event.id, statsFilter),
    ...serverSnapshot(isDefault ? event : null, renderedAt),
  });
  const overallQuery = useQuery({
    ...statsQueries.brawlerResult(null, statsFilter),
    ...serverSnapshot(isDefault ? overall : null, renderedAt),
  });

  const eventRetry = useRetry(eventQuery);
  const overallRetry = useRetry(overallQuery);

  const [shown, setShown] = useState<ShownPair | null>(() =>
    statsFilter && isDefault && event && overall ? { filter: statsFilter, event, overall } : null,
  );
  // 지금 조건의 두 값이 모두 왔을 때만 보이는 짝을 바꾼다(앞 렌더의 값을 기억하는 상태 조정, 렌더 중 한 번).
  if (statsFilter && eventQuery.data && overallQuery.data && (shown?.event !== eventQuery.data || shown?.overall !== overallQuery.data)) {
    setShown({ filter: statsFilter, event: eventQuery.data, overall: overallQuery.data });
  }
  const busy = shown !== null && !sameStatsFilter(shown.filter, statsFilter);
  const failed = eventRetry.failed || overallRetry.failed;

  const joined = useMemo(() => (shown ? joinResultRows(shown.event.items, shown.overall.items) : []), [shown]);
  const showBan = useMemo(() => hasBanRate(joined), [joined]);
  const shownSort = visibleResultSort(sort, showBan);
  const rows = useMemo(() => sortResultRows(joined, shownSort), [joined, shownSort]);
  const highest = useMemo(() => highestDiffRows(joined).map(toResultRowView), [joined]);

  const reset = () => {
    if (patches[0]) setFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate: patches[0].patchDate });
    // 누른 버튼이 사라지면 포커스가 문서 처음으로 빠진다: 첫 셀렉트(티어 구간)로 옮긴다.
    tierRef.current?.focus();
  };
  // 단추 하나가 두 쿼리를 맡는다: 실패한 쪽만 다시 받는다(useRetry 의 retry 는 실패한 쿼리만 받는다).
  const retry = () => {
    eventRetry.retry();
    overallRetry.retry();
  };
  // 성공 뒤 포커스: 두 쿼리 모두 같은 제목을 쓴다. 오류 카드가 남아 있으면(다른 쪽이 아직 실패 · 다시 시도 중) 단추에 포커스가 있어 옮기지 않는다.
  const { focusRef: eventFocusRef } = eventRetry;
  const { focusRef: overallFocusRef } = overallRetry;
  const titleRef = useCallback(
    (el: HTMLElement | null) => {
      eventFocusRef(el);
      overallFocusRef(el);
    },
    [eventFocusRef, overallFocusRef],
  );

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
  // 표가 없으면(처음 받는 중 · 실패 · 0건) 머리에도 통계 값이 없다.
  let meta: MapHeroMeta | null = null;
  let brawlers: readonly ResultRowView[] = [];
  if (failed) {
    body = (
      <StateCard>
        <StateView
          type="season-stats-error"
          actions={
            <Button variant="secondary" busy={eventRetry.retrying || overallRetry.retrying} onClick={retry}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (!shown || (busy && rows.length === 0)) {
    // 앞 조건 결과가 0행이어도 받는 동안은 받는 중이다: 빈 화면은 새 결과가 0행으로 확정됐을 때만(RankStats 와 같은 규칙).
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    // 기본 조건이면 되돌릴 것이 없다: 초기화 대신 '데이터가 부족해요'(티어 있는 브롤러가 없다).
    body = isDefaultStatsFilter(shown.filter, patches) ? (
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
    const lastBattleAt = patches.find((p) => p.patchDate === shown.filter.patchDate)?.lastBattleAt;
    meta = { battles: formatNumber(shown.event.totalBattleCount), lastBattleAt: lastBattleAt ?? null };
    brawlers = highest;
    body = (
      <>
        <ResultStatsTable rows={rows} sort={shownSort} onSort={setSort} busy={busy} showBan={showBan} />
        <AdUnit slot={AD_SLOTS.eventDetail} />
      </>
    );
  }

  return (
    <>
      <MapHero {...hero} tracked meta={meta} brawlers={brawlers} />
      <StatsFilterBar tierRef={tierRef} filter={filter} onChange={setFilter} patches={patches} />
      <StatsTitle titleRef={titleRef} />
      {body}
    </>
  );
}
