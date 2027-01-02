"use client";

import { useId, type ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { BrawlerAvatar, Button, Card, DataTable, Dialog, MetricDescription, NameCell, Skeleton, StateView, TableRow } from "@/ds/components";
import type { MatchupRow } from "@/domains/statistics/matchupRows";
import { CARD_ROWS, toMatchupView } from "../_lib/matchupRows";

export type MatchupColumns = {
  /** 첫 열: '상대' 또는 '팀원'. */
  subject: string;
  /** 승률 열: 주어를 쓴다 — '콜트 승률'(상대) · '조합 승률'(조합)(DataTable README). */
  rate: string;
  /** 승률 열의 설명: 누구의 승률인지(README MetricDescription). */
  rateDescription: string;
};

type TableProps = {
  rows: readonly MatchupRow[];
  columns: MatchupColumns;
  busy?: boolean;
  /** 카드의 3인 표: 1024 미만은 초상만 두고 이름은 화면 밖 글자(시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 32장, 대화상자 표는 이름을 둔다). */
  portraitOnlyMobile?: boolean;
} & ({ "aria-labelledby": string } | { "aria-label": string });

/** 상대 · 조합 표(보드 '이기는 법'): 이름 · 승률 · 전투. 한 명 줄은 행 전체가 그 브롤러 상세 링크, 3인 줄은 한 사람마다 링크다. */
export function MatchupTable({ rows, columns, busy, portraitOnlyMobile, ...label }: TableProps) {
  return (
    <DataTable busy={busy} {...label}>
      <thead>
        <tr>
          <th scope="col">{columns.subject}</th>
          <th className="isg-col-num isg-num" scope="col" aria-label={columns.rate}>
            {columns.rate}
            <MetricDescription metric={columns.rate} text={columns.rateDescription} />
          </th>
          <th className="isg-col-count isg-num" scope="col">
            전투
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const v = toMatchupView(row);
          const members = v.members.map((m) => ({
            ...m,
            avatar: <BrawlerAvatar name={m.name} rarity={m.rarity} imageUrl={m.portraitUrl} decorative />,
          }));
          return (
            <TableRow key={v.key}>
              {v.href ? (
                // 상세 → 상세 미리 받기도 첫 요청 생성을 일으켜 끈다(조정자 결정 2026-12-08). 대화상자 표도 이 부품이다.
                <NameCell href={v.href} name={v.name} avatar={members[0].avatar} prefetch={false} />
              ) : (
                <td>
                  <div className="isg-table__members">
                    {members.map((m) => (
                      <Link key={m.id} className="isg-table__member" href={m.href} prefetch={false}>
                        {m.avatar}
                        <span className={clsx("isg-table__title", portraitOnlyMobile && "max-lg:sr-only")}>{m.name}</span>
                      </Link>
                    ))}
                  </div>
                </td>
              )}
              <td className="isg-num">
                <span className="isg-table__strong">{v.winRate}</span>
              </td>
              <td className="isg-num">{v.battles}</td>
            </TableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}

/** 카드 자리의 받는 중 덩어리(StateView README '불러오는 중'). */
function LoadingRows() {
  return (
    <div className="flex flex-col gap-12 px-12 pb-16" aria-busy="true">
      {Array.from({ length: CARD_ROWS }, (_, i) => (
        <span key={i} className="flex items-center gap-12">
          <Skeleton shape="portrait" />
          <Skeleton width="40%" />
        </span>
      ))}
    </div>
  );
}

export type MatchupCardProps = {
  title: string;
  /** '전체 보기' 대화상자 제목(예: '콜트에게 어려운 상대'). */
  dialogTitle: string;
  columns: MatchupColumns;
  /** 거르고 정렬한 줄 전부. undefined 면 아직 없다(받는 중 · 실패). */
  rows: readonly MatchupRow[] | undefined;
  /** 조건을 바꾸는 중(앞 표를 보이는 동안). */
  busy: boolean;
  /** 앞 값 없이 받지 못했을 때 다시 받기. 실패가 아니면 null. */
  onRetry: (() => void) | null;
  /** 다시 받는 중: [다시 시도] 가 진행 중이 된다. */
  retrying?: boolean;
  /** 카드 제목(h3)을 받는 자리: 다시 시도가 성공해 단추가 사라지면 부르는 쪽이 여기로 포커스를 옮긴다. */
  titleRef?: (el: HTMLElement | null) => void;
  /** 744 미만 세그먼트가 고르지 않은 카드(데스크탑은 늘 보인다). */
  hiddenOnMobile: boolean;
  portraitOnlyMobile?: boolean;
};

/**
 * '이기는 법' 카드 하나(보드 `section.isg-card` 머리 + 카드 끝까지 닿는 표, 몸통 없는 Card). 카드에는 앞 다섯 줄, '전체 보기' 는 거른 줄 전부를 대화상자로 연다
 * (다섯 줄 이하면 같은 줄이라 두지 않는다).
 */
export function MatchupCard({
  title,
  dialogTitle,
  columns,
  rows,
  busy,
  onRetry,
  retrying,
  titleRef,
  hiddenOnMobile,
  portraitOnlyMobile,
}: MatchupCardProps) {
  const titleId = useId();

  let body: ReactNode;
  if (rows === undefined && onRetry) {
    body = (
      <StateView
        type="season-stats-error"
        actions={
          <Button variant="secondary" busy={retrying} onClick={onRetry}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (rows === undefined || (busy && rows.length === 0)) {
    // 앞 조건이 0행이어도 받는 동안은 받는 중이다: '데이터가 부족해요' 는 새 결과가 0행으로 확정됐을 때만.
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body = <StateView type="insufficient" />;
  } else {
    body = (
      <MatchupTable
        rows={rows.slice(0, CARD_ROWS)}
        columns={columns}
        busy={busy}
        portraitOnlyMobile={portraitOnlyMobile}
        aria-labelledby={titleId}
      />
    );
  }

  return (
    <Card
      flush
      titleId={titleId}
      titleRef={titleRef}
      title={title}
      className={clsx(hiddenOnMobile && "max-md:hidden")}
      action={
        rows && rows.length > CARD_ROWS ? (
          <Dialog title={dialogTitle} wide flush trigger={<Button variant="text">전체 보기</Button>}>
            <MatchupTable rows={rows} columns={columns} aria-label={dialogTitle} />
          </Dialog>
        ) : null
      }
    >
      {body}
    </Card>
  );
}
