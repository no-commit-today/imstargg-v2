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
import { useRowMove } from "@/web/useRowMove";
import { toResultRowView, type ResultSortKey, type ResultStatRow } from "../_lib/resultRows";
import { STATS_TITLE_ID } from "./StatsParts";

/** 1024 미만에서 보이는 열: 브롤러 · 티어 · 승률 · 픽률 · 펼침. */
const MOBILE_COLUMNS = 5;

export interface ResultStatsTableProps {
  /** 정렬한 행. 순위는 이 순서다. */
  rows: readonly ResultStatRow[];
  sort: TableSort<ResultSortKey>;
  onSort: (next: TableSort<ResultSortKey>) => void;
  /** 조건을 바꾸는 중(앞 표를 보이는 동안). */
  busy: boolean;
  /** 경쟁전 밴률 열과 펼친 항목을 둘지(이벤트 통계의 행 하나라도 밴률이 있을 때, 설계 `docs/superpowers/specs/2026-12-14-brawler-ban-rate-screen-design.md` 결정 1 · 9). */
  showBan: boolean;
}

/**
 * 결과형 이벤트 통계 표(보드 MapDesktop · MapMobile, README DataTable spread). 행 전체가 브롤러 상세 링크이고(미리 받지 않는다),
 * 1024 미만은 펼침 단추로 전체 대비 · 전체 승률 · 전투를 연다. '함께하면 좋은 브롤러' 열은 이벤트별 짝 API 가 없어
 * 그리지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절, 모든 이벤트 짝으로 대신 채우지 않는다).
 */
export function ResultStatsTable({ rows, sort, onSort, busy, showBan }: ResultStatsTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<ResultSortKey>) => {
    capture();
    onSort(next);
  };

  return (
    <DataTable spread busy={busy} aria-labelledby={STATS_TITLE_ID}>
      <thead>
        <tr>
          <th className="isg-col-rank isg-col-desktop" scope="col">
            순위
          </th>
          {/*
            보드의 남는 폭을 갖던 '함께하면 좋은 브롤러' 열(폭 클래스 없음)을 그리지 않는다. 숫자 열은 보드 폭 그대로 오른쪽에 모으고
            빈 폭은 이름 열이 갖는다(관문 결정 2026-12-08, /brawlers 와 같다).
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
          <SortHeader className="isg-col-wide isg-num" sortKey="diff" sort={sort} onSort={sortBy}>
            전체 대비
          </SortHeader>
          <SortHeader className="isg-col-wide isg-num" sortKey="battleCount" sort={sort} onSort={sortBy}>
            전투
          </SortHeader>
          <ToggleHeader />
        </tr>
      </thead>
      <tbody ref={bodyRef}>
        {rows.map((row, i) => {
          const v = toResultRowView(row);
          return (
            <ExpandableRow
              key={v.id}
              data-row-key={v.id}
              toggleLabel={`${v.name} 더 보기`}
              colSpan={MOBILE_COLUMNS}
              detail={
                <DetailList>
                  {showBan ? <DetailItem term="밴률">{v.banRate ?? <TableNoValue />}</DetailItem> : null}
                  <DetailItem term="전체 대비">{v.diff ?? <TableNoValue />}</DetailItem>
                  <DetailItem term="전체 승률">{v.overallWinRate ?? <TableNoValue />}</DetailItem>
                  <DetailItem term="전투">{v.battles}</DetailItem>
                </DetailList>
              }
            >
              <td className="isg-table__rank isg-col-desktop">{i + 1}</td>
              <NameCell
                href={v.href}
                name={v.name}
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
              <td className="isg-col-wide isg-num">
                {v.diff ? (
                  // 전체 승률은 마우스를 올리면 보이는 이름(isg-table__hint 는 행 링크 위에 놓인다, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 36장)
                  <span className="isg-table__hint text-ink-2" title={v.overallWinRate ? `전체 승률 ${v.overallWinRate}` : undefined}>
                    {v.diff}
                  </span>
                ) : (
                  <TableNoValue />
                )}
              </td>
              <td className="isg-col-wide isg-num">{v.battles}</td>
            </ExpandableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}
