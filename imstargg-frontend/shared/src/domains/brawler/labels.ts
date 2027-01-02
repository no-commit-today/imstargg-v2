import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";

const RARITY_LABEL_KO: Record<BrawlerRarity, string> = {
  STARTING_BRAWLER: "기본",
  RARE: "희귀",
  SUPER_RARE: "초희귀",
  EPIC: "영웅",
  MYTHIC: "신화",
  LEGENDARY: "전설",
  ULTRA_LEGENDARY: "울트라 전설",
};

const ROLE_LABEL_KO: Record<BrawlerRole, string> = {
  DAMAGE_DEALER: "대미지 딜러",
  TANK: "탱커",
  MARKSMAN: "저격수",
  ASSASSIN: "어쌔신",
  SUPPORT: "서포터",
  CONTROLLER: "컨트롤러",
  ARTILLERY: "투척수",
};

const ROLE_ICON: Record<BrawlerRole, string> = {
  DAMAGE_DEALER: "icon_class_damage.svg",
  TANK: "icon_class_tank.svg",
  MARKSMAN: "icon_class_marksmen.svg",
  ASSASSIN: "icon_class_assassin.svg",
  SUPPORT: "icon_class_support.svg",
  CONTROLLER: "icon_class_controller.svg",
  ARTILLERY: "icon_class_artillery.svg",
};

/*
 * 아래 찾는 함수가 모르는 값(게임에 새로 생긴 역할 · 희귀도)의 답을 정한다: 글자는 빈 글자, 아이콘은 null.
 * 화면은 표를 직접 색인하지 않는다(렌더 중 TypeError · 'undefined' 글자를 막는다).
 */

/** 백엔드 역할 값 전부(검사용). */
export const BRAWLER_ROLES = Object.keys(ROLE_LABEL_KO) as BrawlerRole[];

/** 역할을 늘어놓는 차례(RoleFilter · RecentSummary README 의 한 가지 차례). */
export const BRAWLER_ROLE_ORDER: readonly BrawlerRole[] = [
  "TANK",
  "DAMAGE_DEALER",
  "ASSASSIN",
  "MARKSMAN",
  "ARTILLERY",
  "CONTROLLER",
  "SUPPORT",
];

export function roleLabel(role: BrawlerRole): string {
  return ROLE_LABEL_KO[role] ?? "";
}

export function rarityLabel(rarity: BrawlerRarity): string {
  return RARITY_LABEL_KO[rarity] ?? "";
}

/** 역할 아이콘의 public 경로. 모르는 역할이면 null. */
export function roleIconUrl(role: BrawlerRole): string | null {
  const icon = ROLE_ICON[role];
  return icon ? `/assets/${icon}` : null;
}
