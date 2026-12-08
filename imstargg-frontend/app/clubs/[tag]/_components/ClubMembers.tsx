"use client";

import { useId, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  BrawlerAvatar,
  Button,
  DataTable,
  NameCell,
  SortHeader,
  StateView,
  TableNoValue,
  TableRow,
  type TableSort,
} from "@/ds/components";
import type { ClubMember } from "@/domains/club/model";
import { useRevealFocus } from "@/web/useRevealFocus";
import { useRowMove } from "@/web/useRowMove";
import { DEFAULT_MEMBER_SORT, MEMBERS_FIRST_PAGE, sortMemberRows, toMemberRow, type MemberSortKey } from "../_lib/clubView";

/**
 * 멤버 묶음(보드 ClubDesktop 5 · ClubMobile 6·7). 1024 이상은 카드 머리 '멤버 N명' + 표, 1024 미만은 카드 밖 제목 + 표 카드다:
 * 바깥 section 이 1024 이상에서만 카드 면이고, 안쪽 카드는 1024 이상에서 `contents` 로 풀린다(제목 글자 단계는 두 모양 모두
 * `isg-card__title` 이 보드의 title-section · 카드 제목과 같다).
 * 표: 순위(1024 이상, 지금 정렬의 차례) · 멤버(얼굴 · 이름 · 태그) · 역할(글자) · 트로피. 정렬은 역할 · 트로피 머리, 주소에 남기지 않는다.
 * 첫 15명 뒤는 [더 보기] 로 편다. 행 링크는 플레이어 상세(요청 때 그린다)라 미리 받지 않는다. 멤버가 없으면 표 자리는 상태 카드다.
 */
export function ClubMembers({ members, className }: { members: readonly ClubMember[]; className?: string }) {
  const titleId = useId();
  const [sort, setSort] = useState<TableSort<MemberSortKey>>(DEFAULT_MEMBER_SORT);
  const [expanded, setExpanded] = useState(false);
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const capture = useRowMove(bodyRef, sort);
  const sortBy = (next: TableSort<MemberSortKey>) => {
    capture();
    setSort(next);
  };

  const rows = useMemo(() => sortMemberRows(members, sort), [members, sort]);
  const shown = expanded ? rows : rows.slice(0, MEMBERS_FIRST_PAGE);

  // [더 보기] 는 누르면 사라진다: 포커스를 새로 보인 첫 행(16번째)으로 옮긴다.
  const { linkRef, revealFrom } = useRevealFocus();
  const expand = () => {
    revealFrom(MEMBERS_FIRST_PAGE);
    setExpanded(true);
  };

  return (
    <section
      className={clsx("isg-card flex flex-col gap-8 max-lg:rounded-none max-lg:bg-transparent lg:gap-0", className)}
      aria-labelledby={titleId}
    >
      <header className="isg-card__head max-lg:min-h-0 max-lg:p-0">
        <h2 id={titleId} className="isg-card__title flex items-baseline gap-8">
          멤버
          <span className="text-(length:--fs-small) leading-(--lh-small) font-normal text-ink-2">{`${members.length}명`}</span>
        </h2>
      </header>
      <div className="isg-card lg:contents">
        {members.length === 0 ? (
          // DS StateView 표에 클럽 멤버 줄이 없어 기록 없음(inbox · empty)에 문구만 덮는다.
          <StateView kind="battles-empty" title="클럽 멤버가 없어요" />
        ) : (
          <>
            <DataTable aria-label="클럽 멤버 목록">
              <thead>
                <tr>
                  <th className="isg-col-rank isg-col-desktop" scope="col">
                    순위
                  </th>
                  <th scope="col">멤버</th>
                  <SortHeader className="w-64 lg:w-88" sortKey="role" sort={sort} onSort={sortBy}>
                    역할
                  </SortHeader>
                  <SortHeader className="isg-col-count isg-num" sortKey="trophies" sort={sort} onSort={sortBy}>
                    트로피
                  </SortHeader>
                </tr>
              </thead>
              <tbody ref={bodyRef}>
                {shown.map((member, i) => {
                  const v = toMemberRow(member);
                  return (
                    <TableRow key={v.key} data-row-key={v.key}>
                      <td className="isg-table__rank isg-col-rank isg-col-desktop">{i + 1}</td>
                      <NameCell
                        linkRef={linkRef(i)}
                        href={v.href}
                        name={v.name}
                        prefetch={false}
                        avatar={<BrawlerAvatar kind="player" name={v.name} imageUrl={v.iconUrl} decorative />}
                        sub={v.tag}
                      />
                      <td className="text-ink-2">{v.role ?? <TableNoValue />}</td>
                      <td className="isg-num">{v.trophies}</td>
                    </TableRow>
                  );
                })}
              </tbody>
            </DataTable>
            {!expanded && rows.length > MEMBERS_FIRST_PAGE ? (
              <div className="flex justify-center px-16 pt-4 pb-12">
                <Button variant="secondary" onClick={expand}>
                  더 보기
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
