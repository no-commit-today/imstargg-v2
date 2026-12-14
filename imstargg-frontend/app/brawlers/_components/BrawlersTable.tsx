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
  TableRole,
  TierBadge,
  ToggleHeader,
  type TableSort,
} from "@/ds/components";
import type { StatsFilter } from "@/domains/statistics/queries";
import { toRowView, type BrawlerSortKey, type BrawlerStatRow } from "../_lib/brawlerRows";
import { HardEnemies } from "./HardEnemies";
import { useRowMove } from "@/web/useRowMove";

/** 1024 미만에서 보이는 열: 브롤러 · 티어 · 승률 · 픽률 · 펼침. */
const MOBILE_COLUMNS = 5;

export interface BrawlersTableProps {
  /** 거르고 정렬한 행. 순위는 이 순서다. */
  rows: readonly BrawlerStatRow[];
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
 * 브롤러 티어 표(보드 MetaDesktop · MetaMobile, README DataTable spread). 행 전체가 상세 링크이고,
 * 1024 미만은 펼침 단추로 전투 · 상대하기 어려운 브롤러를 연다. 데스크탑 '상대하기 어려운 브롤러' 묶음 열은
 * 모든 브롤러를 한 번에 주는 API 가 없어 그리지 않는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
 */
export function BrawlersTable({ rows, sort, onSort, busy, statsFilter, showBan }: BrawlersTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<BrawlerSortKey>) => {
    capture();
    onSort(next);
  };

  return (
    <DataTable spread busy={busy} aria-label="브롤러 티어 표">
      <thead>
        <tr>
          <th className="isg-col-rank isg-col-desktop" scope="col">
            순위
          </th>
          {/*
            보드의 남는 폭을 갖던 '상대하기 어려운 브롤러' 열(폭 클래스 없음)을 그리지 않는다. 그대로 두면 고정 표 배치가
            남는 폭을 유일한 px 열인 순위(44px)에 몰아 준다(1440 에서 481px). 숫자 열은 보드 폭 그대로 오른쪽에 모으고,
            빈 폭은 이름 열이 갖는다(관문 결정 2026-12-08).
          */}
          <th className="isg-col-name lg:w-auto" scope="col">
            브롤러
          </th>
          <SortHeader className="isg-col-tier" sortKey="tier" sort={sort} onSort={sortBy}>
            티어
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="winRate" sort={sort} onSort={sortBy}>
            승률
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="pickRate" sort={sort} onSort={sortBy}>
            픽률
          </SortHeader>
          {showBan ? (
            <SortHeader className="isg-col-wide isg-num" sortKey="banRate" sort={sort} onSort={sortBy}>
              밴률
            </SortHeader>
          ) : null}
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
                  {showBan ? <DetailItem term="밴률">{v.banRate ?? <TableNoValue />}</DetailItem> : null}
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
                sub={<TableRole name={v.roleName} src={v.roleIconUrl} />}
              />
              <td>
                <TierBadge tier={v.tier} />
              </td>
              <td className="isg-num">
                <span className="isg-table__strong">{v.winRate}</span>
              </td>
              <td className="isg-num">{v.pickRate}</td>
              {showBan ? <td className="isg-col-wide isg-num">{v.banRate ?? <TableNoValue />}</td> : null}
              <td className="isg-col-wide isg-num">{v.battles}</td>
            </ExpandableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}
