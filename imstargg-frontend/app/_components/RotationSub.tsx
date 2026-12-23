"use client";

import { formatRemaining } from "@/lib/time";
import { useNow } from "@/web/useNow";

/**
 * '지금 진행 중' 카드의 작은 줄: 모드 이름 · 남은 시간(큰 단위 하나). 744 미만에서 모드 이름은 그림이 맡아 화면 밖에 둔다.
 * 끝난 이벤트는 시간 없이 모드 이름만 보인다(CDN 에 잠깐 남은 지난 이벤트에 '종료 남음' 이 나오지 않게).
 */
export function RotationSub({ modeName, endTime, renderedAt }: { modeName: string; endTime: string; renderedAt: number }) {
  const now = useNow(renderedAt);
  if (Date.parse(endTime) <= now)
    return (
      <span className="isg-now__sub">
        <span className="isg-now__mode-name">{modeName}</span>
      </span>
    );
  return (
    <span className="isg-now__sub">
      <span className="isg-sr isg-now__mode-name">{`${modeName} · `}</span>
      <span className="isg-now__left">{`${formatRemaining(endTime, now)} 남음`}</span>
    </span>
  );
}
