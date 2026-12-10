"use client";

import type { ReactNode, RefObject } from "react";
import { Skeleton } from "@/ds/components";
import type { StatsPatch } from "@/domains/statistics/patch";
import { StatsFilterBar } from "@/features/stats-filter/StatsFilterBar";
import { StatsMetaLine } from "@/features/stats-meta/StatsMetaLine";
import type { StatsFilterChange, StatsFilterState } from "@/features/stats-filter/useStatsFilter";

/** 표 제목의 id(표는 `aria-labelledby` 로 이 제목을 이름으로 쓴다). 한 쪽에 하나다. */
export const STATS_TITLE_ID = "stats-title";

/**
 * '이벤트 통계' 제목: 1024 미만 title-section, 이상 title-3(보드).
 * `titleRef` 는 다시 시도가 성공해 단추가 사라진 뒤 포커스를 받는 자리다.
 */
export function StatsTitle({ titleRef }: { titleRef?: (el: HTMLElement | null) => void } = {}) {
  return (
    <h2 id={STATS_TITLE_ID} ref={titleRef} className="m-0 font-bold text-(length:--fs-card-title) leading-(--lh-card-title)">
      이벤트 통계
    </h2>
  );
}

/** 메타 줄의 값: 전투 수 글자(순위형은 응답에 없어 null) · 마지막 전투 시각(없으면 null). 둘 다 없으면 메타 줄이 없다. */
export interface StatsMeta {
  battles: string | null;
  lastBattleAt: string | null;
}

/**
 * 필터 줄(티어 구간 · 패치)과 메타 줄. 데스크탑은 한 줄 양 끝, 1024 미만은 필터 아래 오른쪽(보드).
 * 메타 줄은 표가 있을 때만 준다(0건 · 실패 · 받는 중에는 없다).
 */
export function StatsFilterRow({
  filter,
  onChange,
  patches,
  meta,
  renderedAt,
  tierRef,
}: {
  filter: StatsFilterState;
  onChange: (change: StatsFilterChange) => void;
  patches: StatsPatch[];
  meta: StatsMeta | null;
  renderedAt: number;
  tierRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-12">
      <StatsFilterBar filter={filter} onChange={onChange} patches={patches} tierRef={tierRef} />
      {meta ? (
        <StatsMetaLine battles={meta.battles} lastBattleAt={meta.lastBattleAt} renderedAt={renderedAt} className="max-lg:self-end" />
      ) : null}
    </div>
  );
}

/** 상태 화면은 표 자리를 그대로 차지한다(보드: 카드 안 StateView). */
export function StateCard({ children }: { children: ReactNode }) {
  return <div className="isg-card">{children}</div>;
}

/** 앞 표 없이 받는 중(다른 조건 주소로 바로 들어온 경우): 표 자리의 덩어리(StateView README). */
export function LoadingRows() {
  return (
    <div className="isg-card flex flex-col gap-12 p-12" aria-busy="true">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="flex items-center gap-12">
          <Skeleton shape="portrait" />
          <Skeleton width="40%" />
        </span>
      ))}
    </div>
  );
}
