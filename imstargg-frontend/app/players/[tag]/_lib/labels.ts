import type { BrawlerRole } from "@/domains/brawler/dto";

/** 역할 차례(RoleFilter · RecentSummary README 의 한 가지 차례). */
export const ROLE_ORDER: readonly BrawlerRole[] = [
  "TANK",
  "DAMAGE_DEALER",
  "ASSASSIN",
  "MARKSMAN",
  "ARTILLERY",
  "CONTROLLER",
  "SUPPORT",
];

const DASH = "–";

/** 승률을 정수 퍼센트로(0.604 → 60). 셀 수 없으면 null. 글자 · 도넛 · 이름표가 같은 반올림을 쓴다. */
export function percentInt(rate: number | null): number | null {
  return rate === null ? null : Math.round(rate * 100);
}

/** 승률을 정수 % 로("60%"). 셀 수 없으면 '–'. 최근 전투 요약 · 머리 지표 · 모드별 승률이 같은 글자를 쓴다. */
export function percentText(rate: number | null): string {
  const pct = percentInt(rate);
  return pct === null ? DASH : `${pct}%`;
}

/** 승 ÷ (승 + 패). 둘 다 0 이면 null(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절: 무승부는 승패에서 뺀다). */
export function decidedRate(victories: number, defeats: number): number | null {
  const decided = victories + defeats;
  return decided === 0 ? null : victories / decided;
}
