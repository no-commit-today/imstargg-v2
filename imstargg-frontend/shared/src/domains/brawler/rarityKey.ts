import type { BrawlerRarity } from "@/domains/brawler/dto";

/**
 * 희귀도 색 키(디자인 시스템 BrawlerAvatar · BrawlerHero 의 `data-rarity`).
 * 도메인은 디자인 시스템을 import 하지 않아 이름을 여기에 따로 둔다(같은 글자인지는 테스트가 본다).
 */
export const BRAWLER_RARITY_KEYS = ["starting", "rare", "super-rare", "epic", "mythic", "legendary", "ultra"] as const;
export type BrawlerRarityKey = (typeof BRAWLER_RARITY_KEYS)[number];

const KEY_BY_RARITY: Record<BrawlerRarity, BrawlerRarityKey> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

/** 희귀도 → 색 키. 모르는 희귀도(게임에 새로 생긴 값)는 null(희귀도 바탕 없이 그린다). */
export function brawlerRarityKey(rarity: BrawlerRarity): BrawlerRarityKey | null {
  return KEY_BY_RARITY[rarity] ?? null;
}
