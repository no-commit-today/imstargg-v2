"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Skeleton, StateView } from "@/ds/components";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import type { Retry } from "@/web/queryFailed";
import type { RankingRowView } from "../_lib/rankingRows";
import { RankingTable } from "./RankingTable";

export type RankingResultProps = {
  /** 지금 조건의 줄. 받기 전(앞 표도 없음)이면 undefined. */
  rows: readonly RankingRowView[] | undefined;
  /** 오류 상태 · [다시 시도](진행 중이면 다시 눌러도 요청이 겹치지 않는다) · 성공 뒤 포커스 자리(새 표의 첫 행 링크, 0건이면 빈 상태 카드). */
  retry: Pick<Retry<unknown>, "failed" | "retrying" | "retry" | "focusRef">;
  /** 앞 표를 두고 다른 조건을 받는 중(`rows` 는 앞 조건의 줄이다). */
  busy: boolean;
  /** 지금(요청 중인) 조건의 표 이름. 표에는 보이는 줄의 조건 이름을 단다. */
  label: string;
  nameHeader: string;
  /** 지금 조건(국가 · 브롤러)의 열쇠. 보이는 줄의 조건이 바뀌면 표를 새로 세워 처음 20행으로 되돌린다. */
  conditionKey: string;
};

/** 앞 표 없이 받는 중(다른 국가 주소로 바로 들어온 경우): 표 자리의 덩어리(StateView README). */
function LoadingRows() {
  return (
    <div className="isg-card flex flex-col gap-12 p-12" aria-busy="true">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="flex items-center gap-12">
          <Skeleton shape="avatar" />
          <Skeleton width="40%" />
        </span>
      ))}
    </div>
  );
}

/**
 * 랭킹 표 자리의 분기: 실패(앞 표 없음) → 받는 중 → 0건 → 표 + 광고(세 주소 공용 랭킹 자리, 데이터가 있을 때만).
 * 상태 카드는 보드대로 `div.isg-card > StateView` 다. DS StateView 표에 랭킹 줄이 없어 통계 줄에 문구만 덮는다.
 */
export function RankingResult({
  rows,
  // JSX ref 로 붙이는 focusRef 가 있어 꺼내 쓴다(객체째면 React Compiler 검사가 객체 전체를 ref 로 본다).
  retry: { failed, retrying, retry, focusRef },
  busy,
  label,
  nameHeader,
  conditionKey,
}: RankingResultProps) {
  // 보이는 줄의 조건(표 이름 · 표를 다시 세울 열쇠). 앞 표를 두고 받는 동안은 앞 조건이라 펼친 행 수와 앞 이름이 남고,
  // 새 줄이 온 렌더에서 함께 바뀌어 새 이름 · 처음 20행으로 한 번에 선다. 앞 렌더의 값을 기억하는 상태 조정이라 렌더 중에 바꾼다.
  const [shown, setShown] = useState({ label, conditionKey });
  if (rows && !busy && (shown.label !== label || shown.conditionKey !== conditionKey)) setShown({ label, conditionKey });

  // 표를 다시 세울 때(열쇠가 바뀜) 앞 표 안(행 링크 · [더 보기])에 있던 포커스를 새 표로 넘긴다. 앞 표가 지워질 때 적고
  // 새 표가 설 때 읽는다. 표가 서지 않은 커밋(0건 · 실패)에서는 넘길 곳이 없어 이 커밋이 끝나면 버린다.
  const focusHandoffRef = useRef(false);
  useEffect(() => {
    focusHandoffRef.current = false;
  });

  if (!rows && failed) {
    return (
      <div className="isg-card">
        <StateView
          kind="season-stats-error"
          title="랭킹을 불러오지 못했어요"
          actions={
            <Button variant="secondary" busy={retrying} onClick={retry}>
              다시 시도
            </Button>
          }
        />
      </div>
    );
  }
  // 앞 국가가 0행이어도 받는 동안은 받는 중이다: '랭킹 기록이 없어요' 는 새 결과가 0행으로 확정됐을 때만.
  if (!rows || (busy && rows.length === 0)) return <LoadingRows />;
  if (rows.length === 0) {
    // 다시 시도가 0건으로 성공해도 포커스가 문서 처음으로 빠지지 않게 이 카드가 포커스 자리다(훅이 옮길 때만 tabindex 를 단다).
    return (
      <div ref={focusRef} className="isg-card">
        <StateView kind="season-stats-empty" title="랭킹 기록이 없어요" />
      </div>
    );
  }
  return (
    <>
      <RankingTable
        key={shown.conditionKey}
        label={shown.label}
        nameHeader={nameHeader}
        rows={rows}
        busy={busy}
        focusRef={focusRef}
        focusHandoffRef={focusHandoffRef}
      />
      <AdUnit slot={AD_SLOTS.ranking} />
    </>
  );
}
