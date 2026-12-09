"use client";

import clsx from "clsx";
import { formatRelativeTime } from "@/lib/time";
import { useNow } from "@/web/useNow";

export type StatsMetaLineProps = {
  /** 전투 수 글자("12,345"). 순위형처럼 응답에 없으면 null. */
  battles: string | null;
  /** 마지막 전투 시각. 없으면 null. */
  lastBattleAt: string | null;
  /** 서버가 그린 시각(ms, ISR). */
  renderedAt: number;
  /** 자리 클래스. */
  className?: string;
};

/**
 * 통계 메타 줄('n전투 · 최근 업데이트: n분 전'). 서버 · 수화 첫 그림은 renderedAt(ISR 이 그린 시각) 기준이라 HTML 과 같고,
 * 붙은 뒤에는 지금 시각으로 바뀐다(30초마다). 시계를 쓰는 가장 작은 자리라 표는 다시 그리지 않는다. 둘 다 없으면 그리지 않는다.
 */
export function StatsMetaLine({ battles, lastBattleAt, renderedAt, className }: StatsMetaLineProps) {
  const now = useNow(renderedAt);
  const parts = [
    battles === null ? null : `${battles}전투`,
    lastBattleAt === null ? null : `최근 업데이트: ${formatRelativeTime(lastBattleAt, now)}`,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  return <p className={clsx("m-0 text-(length:--fs-small) leading-(--lh-small) text-ink-2", className)}>{parts.join(" · ")}</p>;
}
