import { describe, expect, it } from "vitest";
import { BRAWLER_RARITY_KEYS } from "@/domains/brawler/rarityKey";
import { EVENT_MODE_KEYS } from "@/domains/event/modeKey";
import { MODE_KEYS, RARITIES } from "@/ds/components";

/** 공유 코드는 디자인 시스템을 모르고 색 키를 따로 적는다. 웹의 부품이 아는 키와 어긋나면 여기서 짚는다. */
describe("공유 코드의 색 키 ↔ 디자인 시스템", () => {
  it("희귀도 색 키가 RARITIES 와 같다", () => {
    expect([...BRAWLER_RARITY_KEYS]).toEqual([...RARITIES]);
  });

  it("모드 색 키가 ModeLabel 의 data-mode 아홉과 같다", () => {
    expect([...EVENT_MODE_KEYS].sort()).toEqual([...MODE_KEYS].sort());
  });
});
