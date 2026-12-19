import type { FameTier } from "@/domains/player/dto";

const FAME_TIER_NAME: Record<FameTier, string> = {
  GLOBAL: "글로벌",
  LUNAR: "달",
  MARTIAN: "화성",
  SATURNIAN: "토성",
  SOLAR: "태양",
  METEORIC: "유성",
  ALIEN: "외계",
  STARR_FORCE: "스타 포스",
};

const LEVEL_ROMAN: Record<number, string> = { 1: "I", 2: "II", 3: "III" };

// 모르는 등급이나 범위 밖 레벨이면 null — 호출자가 API 원문 이름으로 대신 보인다.
// short 는 '명성' 이라는 이름표 바로 아래에 설 때의 글자다('태양 II').
export function fameTierLabel(tier: FameTier, level: number): { label: string; short: string } | null {
  const name = FAME_TIER_NAME[tier];
  const roman = LEVEL_ROMAN[level];
  if (name === undefined || roman === undefined) return null;
  return { label: `${name} 명성 ${roman}`, short: `${name} ${roman}` };
}
