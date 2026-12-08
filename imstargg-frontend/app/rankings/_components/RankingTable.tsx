"use client";

import { useEffect, useRef, useState } from "react";
import { BrawlerAvatar, Button, DataTable, Delta, NameCell, TableRow } from "@/ds/components";
import { RANKING_PAGE, type RankingRowView } from "../_lib/rankingRows";

export type RankingTableProps = {
  /** 표 이름(보드 '한국 플레이어 트로피 랭킹'). 보이는 줄의 조건이다(받는 동안은 앞 조건). */
  label: string;
  /** 이름 열 머리: '플레이어' · '클럽'. */
  nameHeader: string;
  rows: readonly RankingRowView[];
  /** 국가 · 브롤러를 바꾸는 동안 앞 표를 두고 aria-busy. */
  busy: boolean;
};

/**
 * 랭킹 표 카드(보드 RankingDesktop · RankingMobile): 순위 · 변동 · 이름(얼굴 · 작은 줄) · 트로피, 모든 폭에 네 열이고 펼침이 없다
 * (DataTable '숨는 열이 없는 표'). 처음 20행, [더 보기] 로 20행씩 더 보인다(받아 둔 목록이라 요청이 없다).
 * 행 링크는 요청 때 그리는 플레이어 · 클럽 상세라 미리 받지 않는다. 새 조건의 줄이 오면 부르는 쪽이 key 로 처음 20행으로 되돌린다
 * (받는 동안은 앞 표 그대로라 펼친 행 수가 남는다).
 */
export function RankingTable({ label, nameHeader, rows, busy }: RankingTableProps) {
  const [visible, setVisible] = useState(RANKING_PAGE);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const revealedFrom = useRef<number | null>(null);
  const shown = rows.slice(0, visible);

  // [더 보기] 를 누른 뒤에는 새로 보인 첫 행으로 포커스를 옮긴다(단추가 끝에서 사라져도 포커스가 문서 처음으로 빠지지 않게).
  useEffect(() => {
    const from = revealedFrom.current;
    if (from === null) return;
    revealedFrom.current = null;
    bodyRef.current?.querySelectorAll<HTMLElement>(".isg-table__link")[from]?.focus();
  }, [visible]);

  const more = () => {
    revealedFrom.current = visible;
    setVisible(visible + RANKING_PAGE);
  };

  return (
    <div className="isg-card">
      <DataTable aria-label={label} busy={busy}>
        <thead>
          <tr>
            <th className="isg-col-rank" scope="col">
              순위
            </th>
            <th className="isg-col-num" scope="col">
              변동
            </th>
            <th scope="col">{nameHeader}</th>
            <th className="isg-col-count isg-num" scope="col">
              트로피
            </th>
          </tr>
        </thead>
        <tbody ref={bodyRef}>
          {shown.map((r) => (
            <TableRow key={r.key}>
              <td className="isg-table__rank isg-col-rank">{r.rank}</td>
              <td>
                <Delta kind="rank" value={r.change} />
              </td>
              <NameCell
                href={r.href}
                name={r.name}
                prefetch={false}
                avatar={<BrawlerAvatar kind={r.kind} name={r.name} imageUrl={r.imageUrl} decorative />}
                sub={
                  r.subNum === null ? (
                    r.sub
                  ) : (
                    <>
                      <span className="isg-table__sub-text">{r.sub}</span>{" "}
                      <span className="isg-table__sub-num">{r.subNum}</span>
                    </>
                  )
                }
              />
              <td className="isg-num">
                <span className="isg-table__strong">{r.trophies}</span>
              </td>
            </TableRow>
          ))}
        </tbody>
      </DataTable>
      {rows.length > visible ? (
        <div className="flex justify-center px-16 pt-4 pb-12">
          <Button variant="secondary" onClick={more}>
            더 보기
          </Button>
        </div>
      ) : null}
    </div>
  );
}
