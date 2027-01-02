"use client";

import { useRef } from "react";
import { BrawlerAvatar, DataTable, NameCell, SortHeader, TableRoleName, TableRow } from "@/ds/components";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { RankSortKey, RankStatsRow } from "@/domains/statistics/rankRows";
import type { TableSort } from "@/lib/sort";
import { useRowMove } from "@/web/useRowMove";
import { toRankRowView } from "../_lib/rankRows";
import { STATS_TITLE_ID } from "./StatsParts";

export interface RankStatsTableProps {
  rows: readonly RankStatsRow[];
  sort: TableSort<RankSortKey>;
  onSort: (next: TableSort<RankSortKey>) => void;
  busy: boolean;
}

/**
 * 순위형 이벤트 통계 표(보드 MapDesktop · MapMobile type=rank, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 66장 F7): 순위(744 이상) · 브롤러 · 평균 순위 · 전투.
 * 숨는 열이 없어 펼침이 없고 행이 링크다(미리 받지 않는다). 열이 넷이라 1440 에서 이름과 숫자가 멀어지지 않게 800 까지다.
 */
export function RankStatsTable({ rows, sort, onSort, busy }: RankStatsTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<RankSortKey>) => {
    capture();
    onSort(next);
  };

  return (
    <div className="max-w-800">
      <DataTable busy={busy} aria-labelledby={STATS_TITLE_ID}>
        <thead>
          <tr>
            <th className="isg-col-rank isg-col-desktop" scope="col">
              순위
            </th>
            <th className="isg-col-name" scope="col">
              브롤러
            </th>
            <SortHeader
              className="isg-col-count isg-num"
              sortKey="averageRank"
              sort={sort}
              onSort={sortBy}
              description={METRIC_DESCRIPTION.averageRank}
            >
              평균 순위
            </SortHeader>
            <SortHeader className="isg-col-count isg-num" sortKey="battleCount" sort={sort} onSort={sortBy}>
              전투
            </SortHeader>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {rows.map((row, i) => {
            const v = toRankRowView(row);
            return (
              <TableRow key={v.id} data-row-key={v.id}>
                <td className="isg-table__rank isg-col-desktop">{i + 1}</td>
                <NameCell
                  href={v.href}
                  name={v.name}
                  prefetch={false}
                  avatar={<BrawlerAvatar name={v.name} rarity={v.rarity} imageUrl={v.portraitUrl} decorative />}
                  sub={<TableRoleName name={v.roleName} src={v.roleIconUrl} />}
                />
                <td className="isg-num">
                  <span className="isg-table__strong">{v.averageRank}</span>
                </td>
                <td className="isg-num">{v.battles}</td>
              </TableRow>
            );
          })}
        </tbody>
      </DataTable>
    </div>
  );
}
