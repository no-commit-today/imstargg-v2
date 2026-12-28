import { describe, expect, it } from "vitest";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import { BRAWLER_ROLE_ORDER, BRAWLER_ROLES, rarityLabel, roleIconUrl, roleLabel } from "@/domains/brawler/labels";

describe("역할 · 희귀도 찾는 함수", () => {
  it("아는 값은 글자와 아이콘 경로", () => {
    expect(roleLabel("TANK")).toBe("탱커");
    expect(rarityLabel("ULTRA_LEGENDARY")).toBe("울트라 전설");
    expect(roleIconUrl("MARKSMAN")).toBe("/assets/icon_class_marksmen.svg");
  });
  it("모르는 값(게임에 새로 생긴 값)은 빈 글자 · 아이콘 없음", () => {
    expect(roleLabel("HEALER" as BrawlerRole)).toBe("");
    expect(rarityLabel("COSMIC" as BrawlerRarity)).toBe("");
    expect(roleIconUrl("HEALER" as BrawlerRole)).toBeNull();
  });
});

it("BRAWLER_ROLE_ORDER 는 모든 역할을 한 번씩 담는다", () => {
  expect(BRAWLER_ROLE_ORDER.map(roleLabel)).toEqual(["탱커", "대미지 딜러", "어쌔신", "저격수", "투척수", "컨트롤러", "서포터"]);
  expect([...BRAWLER_ROLE_ORDER].sort()).toEqual([...BRAWLER_ROLES].sort());
});
