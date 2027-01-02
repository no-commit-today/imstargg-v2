"use client";

import { useRef } from "react";
import {
  BrawlerAvatar,
  DataTable,
  DetailItem,
  DetailList,
  ExpandableRow,
  NameCell,
  SortHeader,
  TableNoValue,
  TableRoleName,
  TierBadge,
  ToggleHeader,
} from "@/ds/components";
import type { BrawlerSortKey, BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { StatsFilter } from "@/domains/statistics/queries";
import type { TableSort } from "@/lib/sort";
import { toRowView } from "../_lib/brawlerRows";
import { HardEnemies } from "./HardEnemies";
import { useRowMove } from "@/web/useRowMove";

/** 744 미만에서 보이는 열: 브롤러 · 티어 · 승률 · 픽률 · 펼침. */
const MOBILE_COLUMNS = 5;

export interface BrawlersTableProps {
  /** 거르고 정렬한 행. 순위는 이 순서다. */
  rows: readonly BrawlerStatsRow[];
  sort: TableSort<BrawlerSortKey>;
  onSort: (next: TableSort<BrawlerSortKey>) => void;
  /** 조건을 바꾸는 중(앞 표를 보이는 동안). */
  busy: boolean;
  /** 펼친 행의 상대 통계 조건: 보이는 행의 티어 · 패치(받는 동안은 요청 중인 조건이 아니라 앞 조건). */
  statsFilter: StatsFilter;
  /** 경쟁전 밴률 열과 펼친 항목을 둘지(받은 행 하나라도 밴률이 있을 때, 설계 `docs/superpowers/specs/2026-12-14-brawler-ban-rate-screen-design.md` 결정 1). */
  showBan: boolean;
}

/**
 * 브롤러 티어 표(보드 MetaDesktop · MetaMobile, README DataTable fixed). 행 전체가 상세 링크이고,
 * 744 미만은 펼침 단추로 전투 · 상대하기 어려운 브롤러를 연다. 상대 통계는 펼칠 때 받으므로 펼침 단추가 없는 744 이상에서는 부르지 않는다.
 * 스타플레이어는 744 이상의 열에만 있다(README: 펼친 행에 두지 않는다).
 */
export function BrawlersTable({ rows, sort, onSort, busy, statsFilter, showBan }: BrawlersTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<BrawlerSortKey>) => {
    capture();
    onSort(next);
  };

  return (
    <DataTable layout="fixed" busy={busy} aria-label="브롤러 티어 표">
      <thead>
        <tr>
          <th className="isg-col-rank isg-col-desktop" scope="col">
            순위
          </th>
          <th className="isg-col-name" scope="col">
            브롤러
          </th>
          <SortHeader className="isg-col-tier" sortKey="tier" sort={sort} onSort={sortBy}>
            티어
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="winRate" sort={sort} onSort={sortBy}>
            승률
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="pickRate" sort={sort} onSort={sortBy} description={METRIC_DESCRIPTION.pickRate}>
            픽률
          </SortHeader>
          {showBan ? (
            <SortHeader className="isg-col-wide isg-col-ban isg-num" sortKey="banRate" sort={sort} onSort={sortBy} description={METRIC_DESCRIPTION.banRate}>
              밴률
            </SortHeader>
          ) : null}
          <SortHeader
            className="isg-col-wide isg-col-star isg-num"
            sortKey="starPlayerRate"
            sort={sort}
            onSort={sortBy}
            description={METRIC_DESCRIPTION.starPlayerRate}
          >
            스타플레이어
          </SortHeader>
          <SortHeader className="isg-col-wide isg-num" sortKey="battleCount" sort={sort} onSort={sortBy}>
            전투
          </SortHeader>
          <ToggleHeader />
        </tr>
      </thead>
      <tbody ref={bodyRef}>
        {rows.map((row, i) => {
          const v = toRowView(row);
          return (
            <ExpandableRow
              key={v.id}
              data-row-key={v.id}
              toggleLabel={`${v.name} 더 보기`}
              colSpan={MOBILE_COLUMNS}
              detail={
                <DetailList>
                  {showBan ? (
                    <DetailItem term="밴률" description={METRIC_DESCRIPTION.banRate}>
                      {v.banRate ?? <TableNoValue />}
                    </DetailItem>
                  ) : null}
                  <DetailItem term="전투">{v.battles}</DetailItem>
                  <DetailItem term="상대하기 어려운 브롤러" full>
                    <HardEnemies brawlerId={v.id} filter={statsFilter} />
                  </DetailItem>
                </DetailList>
              }
            >
              <td className="isg-table__rank isg-col-desktop">{i + 1}</td>
              <NameCell
                href={v.href}
                name={v.name}
                // 행이 100줄 넘게 보이는 목록이라 미리 받지 않는다: 상세는 첫 요청 때 만들어 미리 받기마다 쪽 하나를 만든다.
                prefetch={false}
                avatar={<BrawlerAvatar name={v.name} rarity={v.rarity} imageUrl={v.portraitUrl} decorative />}
                sub={<TableRoleName name={v.roleName} src={v.roleIconUrl} />}
              />
              <td>
                <TierBadge tier={v.tier} />
              </td>
              <td className="isg-num">
                <span className="isg-table__strong">{v.winRate}</span>
              </td>
              <td className="isg-num">{v.pickRate}</td>
              {showBan ? <td className="isg-col-wide isg-col-ban isg-num">{v.banRate ?? <TableNoValue />}</td> : null}
              <td className="isg-col-wide isg-col-star isg-num">{v.starPlayerRate}</td>
              <td className="isg-col-wide isg-num">{v.battles}</td>
            </ExpandableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}
