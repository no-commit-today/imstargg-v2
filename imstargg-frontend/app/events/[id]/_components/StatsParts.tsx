"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/ds/components";

/** 표 제목의 id(표는 `aria-labelledby` 로 이 제목을 이름으로 쓴다). 한 쪽에 하나다. */
export const STATS_TITLE_ID = "stats-title";

/**
 * '이벤트 통계' 제목: 744 이상 title-3, 미만은 화면 낭독기에만 남는다(보드).
 * `titleRef` 는 다시 시도가 성공해 단추가 사라진 뒤 포커스를 받는 자리다.
 */
export function StatsTitle({ titleRef }: { titleRef?: (el: HTMLElement | null) => void } = {}) {
  return (
    <h2 id={STATS_TITLE_ID} ref={titleRef} className="isg-sr title-3 md:not-sr-only">
      이벤트 통계
    </h2>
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
