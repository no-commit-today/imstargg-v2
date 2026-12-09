"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button, Filters, SearchField, Select, Skeleton, StateView, type TableSort } from "@/ds/components";
import { isDefaultStatsFilter, sameStatsFilter, statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { formatNumber } from "@/lib/format";
import { formatRelativeTime } from "@/lib/time";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { useShallowSearchParams } from "@/web/shallowSearch";
import { useNow } from "@/web/useNow";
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
import { useRetry } from "@/web/queryFailed";

const STATS_KEYS = { tier: true, patch: true } as const;
const STATS_DEFAULTS = {};
/** 메모리에서 거르는 조건(주소 `role` · `q`). 빈 값이 기본이라 주소에서 빠진다. */
const LIST_DEFAULTS = { role: "", q: "" };

/** 상태 화면은 표 자리를 그대로 차지한다(보드: 카드 안 StateView). */
function StateCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ? `isg-card ${className}` : "isg-card"}>{children}</div>;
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
 * 메타 줄('n전투 · 최근 업데이트: n분 전'). 서버 · 수화 첫 그림은 renderedAt(ISR 이 그린 시각) 기준이라 HTML 과 같고,
 * 붙은 뒤에는 지금 시각으로 바뀐다(30초마다). 시계를 쓰는 가장 작은 자리라 표는 다시 그리지 않는다.
 */
function MetaLine({ battles, lastBattleAt, renderedAt }: { battles: string; lastBattleAt: string; renderedAt: number }) {
  const now = useNow(renderedAt);
  return (
    <p className="text-(length:--fs-small) leading-(--lh-small) text-ink-2 max-lg:self-end">
      {`${battles}전투 · 최근 업데이트: ${formatRelativeTime(lastBattleAt, now)}`}
    </p>
  );
}

/**
 * 브롤러 목록 화면(보드 MetaDesktop · MetaMobile)의 본문. 서버가 받은 기본 조건 통계를 첫 그림으로 쓰고,
 * 티어 · 패치는 주소(`tier` · `patch`) + 쿼리로, 역할 · 이름 · 정렬은 메모리에서 바꾼다.
 * 차례: (h1 · 메타 줄) → 필터 묶음 → 표 또는 상태 → 광고. 1024 미만은 h1 이 isg-sr 이고 메타 줄이 필터 아래 오른쪽이다:
 * 머리 묶음을 `contents` 로 풀고 필터에 `-order-1` 을 주어 CSS 로만 자리를 바꾼다.
 */
export function BrawlersScreen({ brawlers, patches, stats, renderedAt }: BrawlersPageData) {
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
    // ISR 쪽이 만든 뒤 오래 남았으면 서버 값도 오래됐다: 그 나이로 세어 마운트에 다시 받는다.
    initialDataUpdatedAt: renderedAt,
    placeholderData: keepPreviousData,
    enabled: patchDate !== null,
  });
  const { data, failed, retrying, retry, focusRef } = useRetry(query);
  const busy = query.isPlaceholderData;

  // 보이는 데이터의 조건. 앞 표를 두고 받는 동안(placeholder)은 마지막으로 받은 조건이고, 화면 글자(메타 줄 · 펼친 행의 상대)는
  // 요청 중인 조건이 아니라 이것으로 그린다. 앞 렌더의 값을 기억하는 상태 조정이라 렌더 중에 바꾼다(ResultStats 와 같은 방식).
  const [shownFilter, setShownFilter] = useState(statsFilter);
  if (query.data !== undefined && !query.isPlaceholderData && !sameStatsFilter(shownFilter, statsFilter)) {
    setShownFilter(statsFilter);
  }

  const allRows = useMemo(() => (data ? joinBrawlerRows(brawlers, data.items) : []), [brawlers, data]);
  const rows = useMemo(
    () => sortBrawlerRows(filterBrawlerRows(allRows, { role, query: list.q }), sort),
    [allRows, role, list.q, sort],
  );

  const name = list.q.trim();
  // 패치가 없거나, 기본 조건인데 등급 있는 브롤러가 하나도 없으면(새 패치 첫날 등) 준비 중이다.
  const preparing = patchDate === null || (isDefault && !busy && data !== undefined && allRows.length === 0);
  const lastBattleAt = patches.find((p) => p.patchDate === shownFilter.patchDate)?.lastBattleAt;
  const meta = !preparing && data && lastBattleAt ? { battles: formatNumber(data.totalBattleCount), lastBattleAt } : null;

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
  } else if (!data && failed) {
    body = (
      <StateCard>
        <StateView
          kind="season-stats-error"
          actions={
            <Button variant="secondary" busy={retrying} onClick={retry}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (!data || (busy && rows.length === 0)) {
    // 앞 결과가 0행이어도 받는 동안은 받는 중이다: 빈 화면('초기화' · 이름 0건)은 새 결과가 0행으로 확정됐을 때만.
    // 이름 0건도 조건에 달렸다(등급 없는 브롤러는 빠진다): 새 조건에서는 그 이름이 있을 수 있다.
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body = name ? (
      // 끊기지 않는 긴 이름 글자도 칸 안에서 줄을 바꾼다.
      <StateCard className="[overflow-wrap:anywhere]">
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
        <BrawlersTable rows={rows} sort={sort} onSort={setSort} busy={busy} statsFilter={shownFilter} />
        <AdUnit slot={AD_SLOTS.brawlerMeta} />
      </>
    );
  }

  return (
    <>
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        {/* 다시 시도가 성공해 단추가 사라지면 포커스가 여기로 온다 */}
        <h1 ref={focusRef} className="isg-sr title-1 lg:not-sr-only">
          브롤러
        </h1>
        {meta ? <MetaLine battles={meta.battles} lastBattleAt={meta.lastBattleAt} renderedAt={renderedAt} /> : null}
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
