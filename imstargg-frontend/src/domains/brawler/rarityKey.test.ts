import { describe, expect, it } from "vitest";
import { RARITIES } from "@/ds/components";
import type { BrawlerRarity } from "@/domains/brawler/dto";
import { BRAWLER_RARITY_KEYS, brawlerRarityKey } from "@/domains/brawler/rarityKey";

describe("brawlerRarityKey", () => {
  it("희귀도를 색 키로 바꾼다", () => {
    expect(brawlerRarityKey("STARTING_BRAWLER")).toBe("starting");
    expect(brawlerRarityKey("SUPER_RARE")).toBe("super-rare");
    expect(brawlerRarityKey("ULTRA_LEGENDARY")).toBe("ultra");
  });

  it("모르는 희귀도는 null", () => {
    expect(brawlerRarityKey("COSMIC" as BrawlerRarity)).toBeNull();
  });

  it("색 키 목록이 디자인 시스템 RARITIES 와 같다", () => {
    expect([...BRAWLER_RARITY_KEYS]).toEqual([...RARITIES]);
  });
});
