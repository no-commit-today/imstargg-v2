"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Filters, SearchField, Select, Skeleton, StateView, type TableSort } from "@/ds/components";
import { isDefaultStatsFilter, statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { formatNumber } from "@/lib/format";
import { formatRelativeTime } from "@/lib/time";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { useShallowSearchParams } from "@/web/shallowSearch";
import {
  DEFAULT_BRAWLER_SORT,
  filterBrawlerRows,
  joinBrawlerRows,
  parseRole,
  ROLE_OPTIONS,
  sortBrawlerRows,
  type BrawlerSortKey,
} from "../_lib/brawlerRows";
import type { BrawlersPageData } from "../_lib/loadBrawlersPage";
import { BrawlersTable } from "./BrawlersTable";

const STATS_KEYS = { tier: true, patch: true } as const;
const STATS_DEFAULTS = {};
/** 메모리에서 거르는 조건(주소 `role` · `q`). 빈 값이 기본이라 주소에서 빠진다. */
const LIST_DEFAULTS = { role: "", q: "" };

/** 상태 화면은 표 자리를 그대로 차지한다(보드: 카드 안 StateView). */
function StateCard({ children }: { children: ReactNode }) {
  return <div className="isg-card">{children}</div>;
}

/** 앞 표 없이 받는 중(다른 조건 주소로 바로 들어온 경우): 표 자리의 덩어리(StateView README). */
function LoadingRows() {
  return (
    <div className="isg-card flex flex-col gap-12 p-12" aria-busy="true">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="flex items-center gap-12">
          <Skeleton shape="portrait" />
          <Skeleton width="40%" />
        </span>
      ))}
    </div>
  );
}

/**
 * 브롤러 목록 화면(보드 MetaDesktop · MetaMobile)의 본문. 서버가 받은 기본 조건 통계를 첫 그림으로 쓰고,
 * 티어 · 패치는 주소(`tier` · `patch`) + 쿼리로, 역할 · 이름 · 정렬은 메모리에서 바꾼다.
 * 차례: (h1 · 메타 줄) → 필터 묶음 → 표 또는 상태 → 광고. 1024 미만은 h1 이 isg-sr 이고 메타 줄이 필터 아래 오른쪽이다:
 * 머리 묶음을 `contents` 로 풀고 필터에 `-order-1` 을 주어 CSS 로만 자리를 바꾼다.
 */
export function BrawlersScreen({ brawlers, patches, stats }: BrawlersPageData) {
  const { filter, setFilter } = useStatsFilter(STATS_KEYS, STATS_DEFAULTS, patches);
  const [list, setList] = useShallowSearchParams(LIST_DEFAULTS);
  const role = parseRole(list.role);
  const [sort, setSort] = useState<TableSort<BrawlerSortKey>>(DEFAULT_BRAWLER_SORT);

  const patchDate = filter.patchDate;
  const statsFilter: StatsFilter = { tier: filter.tierRange, patchDate: patchDate ?? "" };
  const isDefault = patchDate !== null && isDefaultStatsFilter(statsFilter, patches);
  const query = useQuery({
    ...statisticsQueries.brawlerResult(null, statsFilter),
    // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건으로 바꾸는 동안은 앞 표를 두고 aria-busy.
    initialData: isDefault ? (stats ?? undefined) : undefined,
    placeholderData: keepPreviousData,
    enabled: patchDate !== null,
  });
  const data = query.data;
  const busy = query.isPlaceholderData;

  const allRows = useMemo(() => (data ? joinBrawlerRows(brawlers, data.items) : []), [brawlers, data]);
  const rows = useMemo(
    () => sortBrawlerRows(filterBrawlerRows(allRows, { role, query: list.q }), sort),
    [allRows, role, list.q, sort],
  );

  const name = list.q.trim();
  // 패치가 없거나, 기본 조건인데 등급 있는 브롤러가 하나도 없으면(새 패치 첫날 등) 준비 중이다.
  const preparing = patchDate === null || (isDefault && !busy && data !== undefined && allRows.length === 0);
  const lastBattleAt = patches.find((p) => p.patchDate === patchDate)?.lastBattleAt;
  const meta =
    !preparing && data && lastBattleAt
      ? `${formatNumber(data.totalBattleCount)}전투 · 최근 업데이트: ${formatRelativeTime(lastBattleAt)}`
      : null;

  // 상태 화면의 버튼은 누르면 사라진다: 포커스가 문서 처음으로 빠지지 않게 필터 묶음 안으로 옮긴다.
  const nameRef = useRef<HTMLInputElement>(null);
  const clearName = () => {
    setList({ q: null });
    nameRef.current?.focus();
  };
  const reset = () => {
    if (patches[0]) setFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate: patches[0].patchDate });
    setList({ role: null });
    // 손가락 화면에서 자판이 올라오지 않게 이름 칸이 아니라 첫 셀렉트(티어 구간)로.
    nameRef.current?.closest(".isg-filters")?.querySelector<HTMLElement>(".isg-select")?.focus();
  };

  let body: ReactNode;
  if (preparing) {
    body = (
      <StateCard>
        <StateView kind="preparing" />
      </StateCard>
    );
  } else if (!data && query.isError) {
    body = (
      <StateCard>
        <StateView
          kind="season-stats-error"
          actions={
            <Button variant="secondary" onClick={() => void query.refetch()}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (!data) {
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body = name ? (
      <StateCard>
        <StateView
          kind="brawler-name-empty"
          query={name}
          actions={
            <Button variant="secondary" onClick={clearName}>
              검색어 지우기
            </Button>
          }
        />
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
    body = (
      <>
        <BrawlersTable rows={rows} sort={sort} onSort={setSort} busy={busy} statsFilter={statsFilter} />
        <AdUnit slot={AD_SLOTS.brawlerMeta} />
      </>
    );
  }

  return (
    <>
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        <h1 className="isg-sr title-1 lg:not-sr-only">브롤러</h1>
        {meta ? (
          // 상대 시간은 서버(ISR)와 브라우저의 시각이 달라 글자가 어긋날 수 있다.
          <p className="text-(length:--fs-small) leading-(--lh-small) text-ink-2 max-lg:self-end" suppressHydrationWarning>
            {meta}
          </p>
        ) : null}
      </div>
      <Filters className="max-lg:-order-1">
        <StatsFilterBar
          filter={filter}
          onChange={setFilter}
          patches={patches}
          roleSlot={
            <Select
              label="역할"
              value={role ?? ""}
              options={ROLE_OPTIONS}
              onValueChange={(v) => setList({ role: v === "" ? null : v })}
            />
          }
        />
        <SearchField
          ref={nameRef}
          label="브롤러 이름 검색"
          placeholder="브롤러 이름"
          value={list.q}
          onValueChange={(v) => setList({ q: v })}
        />
      </Filters>
      {body}
    </>
  );
}
