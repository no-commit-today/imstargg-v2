"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Button,
  FilterBar,
  Filters,
  FilterSort,
  RoleFilter,
  SearchField,
  SegmentedControl,
  Select,
  Skeleton,
  StateView,
} from "@/ds/components";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { PlayerBrawler } from "@/domains/player/model";
import type { PlayerSeasonType } from "@/domains/statistics/api";
import { statsQueries } from "@/domains/statistics/queries";
import {
  DEFAULT_OWNED_SORT,
  filterOwnedRows,
  joinOwnedWithSeason,
  sortOwnedRows,
  type OwnedSortKey,
} from "@/features/owned-brawlers/ownedRows";
import type { TableSort } from "@/lib/sort";
import { useShallowSearchParams } from "@/web/shallowSearch";
import { useRowMove } from "@/web/useRowMove";
import type { PlayerBrawlersTabData } from "../_lib/loadPlayerBrawlersTab";
import { OWNED_SORT_OPTIONS, roleCells, type RoleValue } from "../_lib/ownedFilters";
import { OwnedBrawlersTable } from "./OwnedBrawlersTable";
import { useRetry } from "@/web/queryFailed";

/** 주소 키(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): 유형 `type`(trophy · ranked) · 시즌 `season`. 빈 시즌은 그 유형의 최신 시즌이라 주소에서 빠진다. */
const URL_DEFAULTS = { type: "trophy", season: "" };
const TYPE_OPTIONS = [
  { value: "trophy", label: "트로피전" },
  { value: "ranked", label: "경쟁전" },
] as const;

function StateCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className ? `isg-card ${className}` : "isg-card"}>{children}</div>;
}

export type PlayerBrawlersScreenProps = PlayerBrawlersTabData & {
  tag: string;
  owned: readonly PlayerBrawler[];
  /** 브롤러 번호 → 트로피 백분위 글자(서버가 받은 값, 없으면 `{}`). 통계 조건과 상관없이 표에 그대로 내린다. */
  trophyPercentiles: Readonly<Record<number, string>>;
};

/**
 * 브롤러 탭 본문(보드 PlayerBrawlersDesktop · PlayerBrawlersMobile): 유형 · 시즌 · 이름 · 정렬 → 역할 칸 → 보유 브롤러 표.
 * 서버가 받은 기본 조건(트로피전 · 최신 브롤 패스 시즌) 통계를 같은 키일 때만 첫 값으로 쓰고, 유형 · 시즌은 주소 + 쿼리로,
 * 역할 · 이름 · 정렬은 메모리에서 바꾼다. 조건을 바꾸는 동안 앞 표를 두고 `aria-busy`.
 */
export function PlayerBrawlersScreen({
  tag,
  owned,
  brawlPassSeasons,
  rankedSeasons,
  stats,
  trophyPercentiles,
}: PlayerBrawlersScreenProps) {
  const titleId = useId();
  const [params, setParams] = useShallowSearchParams(URL_DEFAULTS);
  const type: PlayerSeasonType = params.type === "ranked" ? "ranked" : "trophy";
  const seasons = type === "trophy" ? brawlPassSeasons : rankedSeasons;
  const asked = Number(params.season);
  const season = seasons.includes(asked) ? asked : (seasons[0] ?? null);
  const isDefault = stats !== null && type === "trophy" && season === stats.season;

  const query = useQuery({
    ...statsQueries.playerSeasonStats(tag, type, season),
    // 서버 값은 같은 키(기본 조건)일 때만. 다른 조건으로 바꾸는 동안은 앞 표를 두고 aria-busy.
    initialData: isDefault ? stats.value : undefined,
    placeholderData: keepPreviousData,
  });
  const { data: seasonData, failed, retrying, retry, focusRef } = useRetry(query);
  const data = season === null ? null : seasonData;
  const busy = query.isPlaceholderData;

  const [role, setRole] = useState<RoleValue>("");
  const [name, setName] = useState("");
  const [sort, setSort] = useState<TableSort<OwnedSortKey>>(DEFAULT_OWNED_SORT);

  const all = useMemo(() => joinOwnedWithSeason(owned, data?.items ?? null), [owned, data]);
  // 앞 시즌이 빈 시즌이어도 다른 시즌을 받는 동안은 받는 중이다: 빈 상태는 새 결과가 빈 시즌으로 확정됐을 때만.
  const statState: "list" | "empty" | "error" | "loading" =
    season === null
      ? "empty"
      : data && data.items.length === 0
        ? busy
          ? "loading"
          : "empty"
        : data
          ? "list"
          : failed
            ? "error"
            : "loading";
  // 역할 칸이 없는 상태(빈 시즌 · 실패 · 받는 중)에는 역할로 거르지 않는다.
  const activeRole: BrawlerRole | null = statState === "list" && role !== "" ? role : null;
  const rows = useMemo(
    () => sortOwnedRows(filterOwnedRows(all, { role: activeRole, query: name }), sort),
    [all, activeRole, name, sort],
  );

  const nameRef = useRef<HTMLInputElement>(null);
  const clearName = () => {
    setName("");
    nameRef.current?.focus();
  };

  // 정렬은 표 머리 · 정렬 셀렉트 · 방향 버튼 어디서 바꿔도 바꾸기 전에 행 자리를 잰다: 행이 새 자리로 미끄러진다(DataTable FLIP).
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<OwnedSortKey>) => {
    capture();
    setSort(next);
  };

  let roleArea: ReactNode;
  if (statState === "list") {
    // 역할 칸도 앞 조건 값으로 그린 것이라 표와 함께 받는 중이다.
    roleArea = <RoleFilter cells={roleCells(all)} value={role} onValueChange={setRole} busy={busy} />;
  } else if (statState === "empty") {
    roleArea = (
      <StateCard>
        <StateView type="season-stats-empty" />
      </StateCard>
    );
  } else if (statState === "error") {
    roleArea = (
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
  } else {
    roleArea = (
      <div className="isg-card flex flex-wrap gap-12 p-12" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} width="20%" />
        ))}
      </div>
    );
  }

  const trimmed = name.trim();
  return (
    <section className="flex flex-col gap-12 md:gap-16" aria-labelledby={titleId}>
      <h2 id={titleId} ref={focusRef} className="isg-sr">
        보유 브롤러
      </h2>
      <div className="flex flex-col gap-12 md:flex-row md:items-center md:gap-8">
        {/* 744 미만에서 시즌은 유형과 한 줄이다: 밀리는 줄(FilterBar)의 화면 여백을 뺀다 */}
        <div className="flex items-center gap-8 md:gap-12">
          <SegmentedControl
            label="전투 유형"
            value={type}
            options={TYPE_OPTIONS}
            onValueChange={(v) => setParams({ type: v, season: null })}
            fill
          />
          <FilterBar className="m-0 flex-none overflow-visible p-0">
            <Select
              label="시즌"
              value={season === null ? "" : String(season)}
              options={seasons.map((s) => ({ value: String(s), label: `시즌 ${s}` }))}
              onValueChange={(v) => setParams({ season: v === String(seasons[0]) ? null : v })}
              disabled={season === null}
            />
          </FilterBar>
        </div>
        <Filters className="md:min-w-0 md:flex-auto">
          <SearchField ref={nameRef} label="브롤러 이름 검색" placeholder="브롤러 이름" value={name} onValueChange={setName} />
          <FilterSort
            order={sort.order}
            onOrderChange={(order) => sortBy({ key: sort.key, order })}
          >
            <Select
              label="정렬"
              value={sort.key}
              options={OWNED_SORT_OPTIONS}
              onValueChange={(key) => sortBy({ key, order: "descending" })}
            />
          </FilterSort>
        </Filters>
      </div>
      {roleArea}
      {rows.length === 0 ? (
        // 끊기지 않는 긴 이름 글자도 칸 안에서 줄을 바꾼다.
        <StateCard className={trimmed ? "[overflow-wrap:anywhere]" : undefined}>
          {trimmed ? (
            <StateView
              type="brawler-name-empty"
              query={trimmed}
              actions={
                <Button variant="secondary" onClick={clearName}>
                  검색어 지우기
                </Button>
              }
            />
          ) : (
            <StateView
              type="stats-empty"
              actions={
                <Button variant="secondary" onClick={() => setRole("")}>
                  초기화
                </Button>
              }
            />
          )}
        </StateCard>
      ) : (
        <OwnedBrawlersTable
          bodyRef={bodyRef}
          rows={rows}
          hasStats={data != null}
          sort={sort}
          onSort={sortBy}
          busy={busy || statState === "loading"}
          labelledBy={titleId}
          trophyPercentiles={trophyPercentiles}
        />
      )}
    </section>
  );
}
