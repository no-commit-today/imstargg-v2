"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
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
  /** 첫 행 링크를 받는 자리: 다시 시도가 성공해 이 표가 서면 부르는 쪽이 여기로 포커스를 옮긴다(useRetry). */
  focusRef: (el: HTMLElement | null) => void;
  /**
   * 표를 다시 세울 때(key) 포커스 넘김. 이 표가 지워질 때 포커스가 안(행 링크 · [더 보기])에 있었으면 참으로 적고,
   * 새로 선 표는 참이면 첫 행 링크로 포커스를 옮긴다(앞 표가 지워지며 포커스가 `<body>` 로 빠졌을 때만).
   */
  focusHandoffRef: RefObject<boolean>;
};

/**
 * 랭킹 표 카드(보드 RankingDesktop · RankingMobile): 순위 · 변동 · 이름(얼굴 · 작은 줄) · 트로피, 모든 폭에 네 열이고 펼침이 없다
 * (DataTable '숨는 열이 없는 표'). 처음 20행, [더 보기] 로 20행씩 더 보인다(받아 둔 목록이라 요청이 없다).
 * 행 링크는 요청 때 그리는 플레이어 · 클럽 상세라 미리 받지 않는다. 새 조건의 줄이 오면 부르는 쪽이 key 로 처음 20행으로 되돌린다
 * (받는 동안은 앞 표 그대로라 펼친 행 수가 남는다).
 */
export function RankingTable({ label, nameHeader, rows, busy, focusRef, focusHandoffRef }: RankingTableProps) {
  const [visible, setVisible] = useState(RANKING_PAGE);
  const cardRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const revealedFrom = useRef<number | null>(null);
  const shown = rows.slice(0, visible);

  // 첫 행 링크를 다시 시도의 포커스 자리로 둔다(첫 행이 바뀌면 다시).
  const firstKey = rows[0]?.key;
  useLayoutEffect(() => {
    focusRef(bodyRef.current?.querySelector<HTMLElement>(".isg-table__link") ?? null);
    return () => focusRef(null);
  }, [focusRef, firstKey]);

  // 표를 다시 세울 때의 포커스 넘김. 지울 때의 정리는 DOM 을 떼기 전에 돌아 포커스가 아직 이 표 안에 있다.
  useLayoutEffect(() => {
    if (focusHandoffRef.current) {
      focusHandoffRef.current = false;
      const active = document.activeElement;
      if (active === null || active === document.body) {
        bodyRef.current?.querySelector<HTMLElement>(".isg-table__link")?.focus();
      }
    }
    const card = cardRef.current;
    return () => {
      focusHandoffRef.current = card?.contains(document.activeElement) ?? false;
    };
  }, [focusHandoffRef]);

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
    <div ref={cardRef} className="isg-card">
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
