"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Filters,
  PageHead,
  SearchField,
  Select,
  SideColumns,
  Skeleton,
  StateView,
  type PageHeadArt,
} from "@/ds/components";
import { hasBanRate } from "@/domains/statistics/banRate";
import {
  DEFAULT_BRAWLER_SORT,
  filterBrawlerRows,
  joinBrawlerRows,
  sortBrawlerRows,
  visibleBrawlerSort,
  type BrawlerSortKey,
} from "@/domains/statistics/brawlerRows";
import type { BrawlerResultStats } from "@/domains/statistics/model";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, toStatsFilter, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { previousPatchDate, toPatchWinRates, winRateChanges, type PatchWinRates } from "@/domains/statistics/winRateChange";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { useStatsFilter } from "@/features/stats-filter/useStatsFilter";
import { formatNumber } from "@/lib/format";
import type { TableSort } from "@/lib/sort";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { useShallowSearchParams } from "@/web/shallowSearch";
import { parseRole, ROLE_OPTIONS } from "../_lib/brawlerRows";
import type { BrawlersPageData } from "../_lib/loadBrawlersPage";
import { BrawlersTable } from "./BrawlersTable";
import { WinRateChangeCards } from "./WinRateChangeCards";
import { serverSnapshot } from "@/web/serverSnapshot";
import { StatsMetaLine, StatsMetaText } from "@/features/stats-meta/StatsMetaLine";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { useRetry } from "@/web/queryFailed";

const STATS_KEYS = { tier: true, patch: true } as const;
const STATS_DEFAULTS = {};
/** 메모리에서 거르는 조건(주소 `role` · `q`). 빈 값이 기본이라 주소에서 빠진다. */
const LIST_DEFAULTS = { role: "", q: "" };

const HEAD_ART: readonly PageHeadArt[] = [
  { src: "/assets/colt_default.webp", height: 106 },
  { src: "/assets/shelly_default.webp", height: 108 },
  { src: "/assets/spike_default.webp", height: 86 },
];

/** 옆 칸이 서는 폭(DS `breakpoint-side`). */
const SIDE_MEDIA = "(min-width: 1200px)";
function subscribeSide(listener: () => void): () => void {
  const media = window.matchMedia(SIDE_MEDIA);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

/** 지금 보이는 표의 통계와 옆 칸이 견주는 앞 패치 승률. 늘 같은 조건(`filter`)의 짝이다. */
interface ShownStats {
  filter: StatsFilter;
  stats: BrawlerResultStats;
  /** 앞 패치가 없거나 받지 못했거나, 옆 칸이 없는 폭이라 받지 않았으면 null. */
  previousWinRates: PatchWinRates | null;
}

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
 * 브롤러 목록 화면(보드 MetaDesktop · MetaMobile · MetaAt744 · MetaAt1024): 머리 띠 → (필터 묶음 → 표 또는 상태 → 광고) + 옆 칸.
 * 서버가 받은 기본 조건 통계를 첫 그림으로 쓰고, 티어 · 패치는 주소(`tier` · `patch`) + 쿼리로, 역할 · 이름 · 정렬은 메모리에서 바꾼다.
 * 옆 칸은 티어 · 패치만 따른다. 표와 앞 패치 통계가 따로 오므로 둘 다 새 조건 값이 올 때까지 앞 조건의 짝을 그대로 보이고
 * (aria-busy) 한 번에 바꾼다: 표와 카드가 어긋나거나 카드가 빠졌다 들어와 본문 폭이 바뀌지 않는다.
 */
export function BrawlersScreen({ brawlers, patches, stats, previousWinRates, renderedAt }: BrawlersPageData) {
  const { filter, setFilter } = useStatsFilter(STATS_KEYS, STATS_DEFAULTS, patches);
  const [list, setList] = useShallowSearchParams(LIST_DEFAULTS);
  const role = parseRole(list.role);
  const [sort, setSort] = useState<TableSort<BrawlerSortKey>>(DEFAULT_BRAWLER_SORT);

  const statsFilter = toStatsFilter(filter);
  const isDefault = isDefaultStatsFilter(statsFilter, patches);
  // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건의 앞 값은 쿼리가 아니라 아래 짝(shown)이 지킨다.
  const query = useQuery({
    ...statsQueries.brawlerResult(null, statsFilter),
    ...serverSnapshot(isDefault ? stats : null, renderedAt),
  });
  const { failed, retrying, retry, focusRef } = useRetry(query);

  // 앞 패치 통계. 기본 조건은 서버가 준 값만 쓰고(서버가 못 받았으면 카드 없이 둔다), 옆 칸이 없는 폭에서는 받지 않는다:
  // 보이지 않는 값 때문에 표가 늦지 않는다. 실패하면 카드만 빠지므로 다시 시도하느라 표를 붙들지 않는다.
  const sideShown = useSyncExternalStore(
    subscribeSide,
    () => window.matchMedia(SIDE_MEDIA).matches,
    () => false,
  );
  const previousDate = statsFilter && !isDefault && sideShown ? previousPatchDate(patches, statsFilter.patchDate) : null;
  const previousQuery = useQuery({
    ...statsQueries.brawlerResult(null, statsFilter && previousDate ? { ...statsFilter, patchDate: previousDate } : null),
    select: toPatchWinRates,
    retry: false,
  });
  const previous = isDefault ? previousWinRates : (previousQuery.data ?? null);

  const [shown, setShown] = useState<ShownStats | null>(() =>
    statsFilter && isDefault && stats ? { filter: statsFilter, stats, previousWinRates } : null,
  );
  // 지금 조건의 두 값이 모두 정해졌을 때만 보이는 짝을 바꾼다(앞 렌더의 값을 기억하는 상태 조정, ResultStats 와 같은 방식).
  if (statsFilter && query.data && !previousQuery.isLoading && (shown?.stats !== query.data || shown.previousWinRates !== previous)) {
    setShown({ filter: statsFilter, stats: query.data, previousWinRates: previous });
  }
  const busy = shown !== null && !sameStatsFilter(shown.filter, statsFilter);
  // 실패한 조건에는 보일 값이 없다: 오류 상태만 두고, 앞 짝은 다음 조건을 받는 동안 다시 보인다.
  const visible = failed ? null : shown;

  const allRows = useMemo(() => (visible ? joinBrawlerRows(brawlers, visible.stats.items) : []), [brawlers, visible]);
  // 옆 칸은 거르기 전 모든 행으로 견준다(역할 · 이름은 옆 칸에 영향을 주지 않는다).
  const changes = useMemo(() => winRateChanges(allRows, visible?.previousWinRates ?? null), [allRows, visible]);
  // 밴률 자리도 거르기 전 모든 행으로 정한다(역할 · 이름으로 걸러도 열이 생기거나 사라지지 않는다).
  const showBan = useMemo(() => hasBanRate(allRows), [allRows]);
  const shownSort = visibleBrawlerSort(sort, showBan);
  const rows = useMemo(
    () => sortBrawlerRows(filterBrawlerRows(allRows, { role, query: list.q }), shownSort),
    [allRows, role, list.q, shownSort],
  );

  const name = list.q.trim();
  // 패치가 없거나, 기본 조건인데 티어 있는 브롤러가 하나도 없으면(새 패치 첫날 등) 준비 중이다.
  const preparing = statsFilter === null || (isDefault && !busy && visible !== null && allRows.length === 0);
  const lastBattleAt = patches.find((p) => p.patchDate === visible?.filter.patchDate)?.lastBattleAt;
  const meta =
    !preparing && visible && lastBattleAt
      ? { battles: formatNumber(visible.stats.totalBattleCount), lastBattleAt, renderedAt }
      : null;

  // 상태 화면의 버튼은 누르면 사라진다: 포커스가 문서 처음으로 빠지지 않게 필터 묶음 안으로 옮긴다.
  const nameRef = useRef<HTMLInputElement>(null);
  const tierRef = useRef<HTMLButtonElement>(null);
  const clearName = () => {
    setList({ q: null });
    nameRef.current?.focus();
  };
  const reset = () => {
    if (patches[0]) setFilter({ tierRange: DEFAULT_TIER_RANGE, patchDate: patches[0].patchDate });
    setList({ role: null });
    // 손가락 화면에서 자판이 올라오지 않게 이름 칸이 아니라 첫 셀렉트(티어 구간)로.
    tierRef.current?.focus();
  };

  let body: ReactNode;
  if (preparing) {
    body = (
      <StateCard>
        <StateView type="preparing" />
      </StateCard>
    );
  } else if (failed) {
    body = (
      <StateCard>
        <StateView
          type="season-stats-error"
          actions={
            <Button variant="secondary" busy={retrying} onClick={retry}>
              다시 시도
            </Button>
          }
        />
      </StateCard>
    );
  } else if (visible === null || (busy && rows.length === 0)) {
    // 앞 결과가 0행이어도 받는 동안은 받는 중이다: 빈 화면('초기화' · 이름 0건)은 새 결과가 0행으로 확정됐을 때만.
    // 이름 0건도 조건에 달렸다(티어 없는 브롤러는 빠진다): 새 조건에서는 그 이름이 있을 수 있다.
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body = name ? (
      // 끊기지 않는 긴 이름 글자도 칸 안에서 줄을 바꾼다.
      <StateCard className="[overflow-wrap:anywhere]">
        <StateView
          type="brawler-name-empty"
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
    body = (
      <>
        <BrawlersTable rows={rows} sort={shownSort} onSort={setSort} busy={busy} statsFilter={visible.filter} showBan={showBan} />
        <AdUnit slot={AD_SLOTS.brawlerMeta} />
      </>
    );
  }

  return (
    <>
      <PageHead
        desktopOnly
        title="브롤러"
        desc="브롤러를 누르면 어려운 상대와 좋은 조합, 빌드까지 볼 수 있어요"
        meta={meta ? <StatsMetaText {...meta} /> : null}
        art={HEAD_ART}
        // 다시 시도가 성공해 단추가 사라지면 포커스가 여기로 온다
        titleRef={focusRef}
      />
      <div className={`${PAGE_CONTENT} pt-16 pb-32 md:pt-20 md:pb-48`}>
        <SideColumns sideLabel="지난 패치와 비교" side={<WinRateChangeCards {...changes} />}>
          <Filters>
            <StatsFilterBar
              tierRef={tierRef}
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
          {/* 744 미만의 전투 수 줄. 이상은 머리 띠에 있다(README PageHead). */}
          {meta ? <StatsMetaLine {...meta} className="justify-self-end md:hidden" /> : null}
          {body}
        </SideColumns>
      </div>
    </>
  );
}
