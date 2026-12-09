import { describe, expect, it } from "vitest";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import { rarityLabel, roleIconUrl, roleLabel } from "@/domains/brawler/labels";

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
