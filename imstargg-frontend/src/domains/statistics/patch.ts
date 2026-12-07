import type { StatisticsPatchResponse } from "@/domains/statistics/dto";

export interface StatsPatch {
  /** yyyy-MM-dd */
  patchDate: string;
  lastBattleAt: string;
}

/** 주소의 값이 목록에 있으면 그 패치일, 없거나 값이 없으면 목록의 첫 항목, 목록이 비었으면 null. */
export function resolvePatchDate(
  patches: StatsPatch[],
  value: string | null | undefined,
): string | null {
  if (patches.length === 0) return null;
  if (value && patches.some((p) => p.patchDate === value)) return value;
  return patches[0].patchDate;
}

/** 목록의 첫 항목인가(주소에서 생략하는 기준). */
export function isRecentPatchDate(patches: StatsPatch[], patchDate: string): boolean {
  return patches.length > 0 && patches[0].patchDate === patchDate;
}

/** "2026-11-11" → "11월 11일 패치". Date 를 거치면 시간대에 따라 하루가 밀려 문자열로 쪼갠다. */
export function formatPatchLabel(patchDate: string): string {
  const [, month, day] = patchDate.split("-");
  return `${Number(month)}월 ${Number(day)}일 패치`;
}

export function toStatsPatch(dto: StatisticsPatchResponse): StatsPatch {
  return { patchDate: dto.patchDate, lastBattleAt: dto.lastBattleAt };
}
