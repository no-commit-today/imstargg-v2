import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import { ROLE_META } from "@/domains/brawler/labels";
import type { Rarity } from "@/ds/components";

/** 서비스 희귀도 → 디자인 시스템 `data-rarity`(작은 대응표는 화면 `_lib` 에 둔다). */
export const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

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

export function roleIconUrl(role: BrawlerRole): string {
  return `/assets/${ROLE_META[role].icon}`;
}

const DASH = "–";

/** 승률을 정수 % 로("60%"). 셀 수 없으면 '–'. 최근 전투 요약 · 머리 지표 · 모드별 승률이 같은 글자를 쓴다. */
export function percentText(rate: number | null): string {
  return rate === null ? DASH : `${Math.round(rate * 100)}%`;
}

/** 승 ÷ (승 + 패). 둘 다 0 이면 null(설계 5절: 무승부는 승패에서 뺀다). */
export function decidedRate(wins: number, losses: number): number | null {
  const decided = wins + losses;
  return decided === 0 ? null : wins / decided;
}
