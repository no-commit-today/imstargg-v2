"use client";

import clsx from "clsx";
import { formatRelativeTime } from "@/lib/time";
import { useNow } from "@/web/useNow";

export type StatsMetaTextProps = {
  /** 전투 수 글자("12,345"). 순위형처럼 응답에 없으면 null. */
  battles: string | null;
  /** 마지막 전투 시각. 없으면 null. */
  lastBattleAt: string | null;
  /** 서버가 그린 시각(ms, ISR). */
  renderedAt: number;
};

/**
 * 통계 메타 줄의 글자('n전투 · 최근 업데이트: n분 전'). 줄을 부품이 그리는 자리(목록 머리 `PageHead` 의 `meta`)에는 이것만 넣는다.
 * 서버 · 수화 첫 그림은 renderedAt(ISR 이 그린 시각) 기준이라 HTML 과 같고, 붙은 뒤에는 지금 시각으로 바뀐다(30초마다).
 * 시계를 쓰는 가장 작은 자리라 표는 다시 그리지 않는다.
 */
export function StatsMetaText({ battles, lastBattleAt, renderedAt }: StatsMetaTextProps) {
  const now = useNow(renderedAt);
  return [
    battles === null ? null : `${battles}전투`,
    lastBattleAt === null ? null : `최근 업데이트: ${formatRelativeTime(lastBattleAt, now)}`,
  ]
    .filter((p) => p !== null)
    .join(" · ");
}

export type StatsMetaLineProps = StatsMetaTextProps & {
  /** 자리 클래스. */
  className?: string;
};

/** 통계 메타 줄. 전투 수도 시각도 없으면 그리지 않는다. */
export function StatsMetaLine({ className, ...text }: StatsMetaLineProps) {
  if (text.battles === null && text.lastBattleAt === null) return null;
  return (
    <p className={clsx("m-0 text-(length:--fs-small) leading-(--lh-small) text-ink-2", className)}>
      <StatsMetaText {...text} />
    </p>
  );
}
