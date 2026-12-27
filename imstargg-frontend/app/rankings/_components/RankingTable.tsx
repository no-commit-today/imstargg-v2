"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { BrawlerAvatar, DataTable, NameCell, RankCell, TableRow } from "@/ds/components";
import { markListOpen } from "@/features/renewal/listOpen";
import type { RankingRowView } from "../_lib/rankingRows";

export type RankingTableProps = {
  /** 표 이름(보드 '한국 플레이어 트로피 랭킹'). 보이는 줄의 조건이다(받는 동안은 앞 조건). */
  label: string;
  /** 줄의 대상. 플레이어(브롤러별 포함)에는 클럽 열이 있다. */
  type: RankingRowView["type"];
  rows: readonly RankingRowView[];
  /** 국가 · 브롤러를 바꾸는 동안 앞 표를 두고 aria-busy. */
  busy: boolean;
  /** 첫 행 링크를 받는 자리: 다시 시도가 성공해 이 표가 서면 부르는 쪽이 여기로 포커스를 옮긴다(useRetry). */
  focusRef: (el: HTMLElement | null) => void;
  /**
   * 표를 다시 세울 때(key) 포커스 넘김. 이 표가 지워질 때 포커스가 안(행 링크)에 있었으면 참으로 적고,
   * 새로 선 표는 참이면 첫 행 링크로 포커스를 옮긴다(앞 표가 지워지며 포커스가 `<body>` 로 빠졌을 때만).
   */
  focusHandoffRef: RefObject<boolean>;
};

/**
 * 랭킹 표(보드 RankingDesktop · RankingMobile): 순위(1 · 2 · 3 배지, 바뀐 줄에만 변동) · 이름 · 트로피, 플레이어는 클럽까지.
 * 플레이어의 클럽은 두 자리에 두고 폭이 하나만 보인다: 744 이상은 끝 열, 미만은 이름 아래.
 * 받은 줄(200)을 한 번에 다 보인다: 끊지 않아 쪽 안 찾기가 모든 줄에 닿는다.
 * 행 링크는 요청 때 그리는 플레이어 · 클럽 상세라 미리 받지 않는다. 새 조건의 줄이 오면 부르는 쪽이 key 로 표를 새로 세운다
 * (받는 동안은 앞 표 그대로다).
 */
export function RankingTable({ label, type, rows, busy, focusRef, focusHandoffRef }: RankingTableProps) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);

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
    const body = bodyRef.current;
    return () => {
      focusHandoffRef.current = body?.contains(document.activeElement) ?? false;
    };
  }, [focusHandoffRef]);

  return (
    <DataTable layout="ranking" aria-label={label} busy={busy}>
      <thead>
        <tr>
          <th className="isg-col-rank" scope="col">
            순위
          </th>
          <th scope="col">{type === "player" ? "플레이어" : "클럽"}</th>
          <th className="isg-col-count isg-num" scope="col">
            트로피
          </th>
          {type === "player" ? (
            <th className="isg-col-club isg-col-desktop" scope="col">
              클럽
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody ref={bodyRef}>
        {rows.map((r) => (
          <TableRow key={r.key}>
            <RankCell rank={r.rank} change={r.change} />
            <NameCell
              href={r.href}
              name={r.name}
              prefetch={false}
              onLinkNavigate={() => markListOpen(r.type, r.key)}
              avatar={<BrawlerAvatar type={r.type} name={r.name} imageUrl={r.imageUrl} decorative />}
              subMobileOnly={type === "player"}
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
            {type === "player" ? <td className="isg-col-club isg-col-desktop">{r.sub}</td> : null}
          </TableRow>
        ))}
      </tbody>
    </DataTable>
  );
}
