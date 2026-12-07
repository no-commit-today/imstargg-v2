import type { FameTier } from "@/domains/player/dto";

const FAME_TIER_LABEL: Record<FameTier, string> = {
  GLOBAL: "글로벌 명성",
  LUNAR: "달 명성",
  MARTIAN: "화성 명성",
  SATURNIAN: "토성 명성",
  SOLAR: "태양 명성",
  METEORIC: "유성 명성",
  ALIEN: "외계 명성",
  STARR_FORCE: "스타 포스 명성",
};

const LEVEL_ROMAN: Record<number, string> = { 1: "I", 2: "II", 3: "III" };

// 모르는 등급이나 범위 밖 레벨이면 null — 호출자가 API 원문 이름으로 대신 보인다.
export function fameTierLabel(tier: FameTier, level: number): string | null {
  const name = FAME_TIER_LABEL[tier];
  const roman = LEVEL_ROMAN[level];
  if (name === undefined || roman === undefined) return null;
  return `${name} ${roman}`;
}
