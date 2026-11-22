import type { RankedRank } from "@/api/types";
import { describe, expect, it } from "vitest";
import { rankedRankColor, rankedRankLabel, rankedRankStickerImage, rankedRankSegmentNumber } from "@/domain/battle/rankedRankLabels";

describe("rankedRankStickerImage", () => {
  it("base tier 별로 단일 자산을 반환한다 (1/2/3 segment 무관)", () => {
    expect(rankedRankStickerImage("BRONZE_1")).toBe("/assets/icon_rank_sticker_bronze.webp");
    expect(rankedRankStickerImage("BRONZE_3")).toBe("/assets/icon_rank_sticker_bronze.webp");
    expect(rankedRankStickerImage("SILVER_2")).toBe("/assets/icon_rank_sticker_silver.webp");
    expect(rankedRankStickerImage("GOLD_2")).toBe("/assets/icon_rank_sticker_gold.webp");
    expect(rankedRankStickerImage("DIAMOND_2")).toBe("/assets/icon_rank_sticker_diamond.webp");
    expect(rankedRankStickerImage("MYTHIC_2")).toBe("/assets/icon_rank_sticker_mythic.webp");
    expect(rankedRankStickerImage("LEGENDARY_2")).toBe("/assets/icon_rank_sticker_legendary.webp");
    expect(rankedRankStickerImage("MASTERS_2")).toBe("/assets/icon_rank_sticker_masters.webp");
    expect(rankedRankStickerImage("PRO")).toBe("/assets/icon_rank_sticker_pro.webp");
  });
});

describe("rankedRankSegmentNumber", () => {
  it("BRONZE_2 는 '2' 를 반환한다", () => {
    expect(rankedRankSegmentNumber("BRONZE_2")).toBe("2");
  });

  it("MASTERS_3 는 '3' 을 반환한다", () => {
    expect(rankedRankSegmentNumber("MASTERS_3")).toBe("3");
  });

  it("PRO 는 단계가 없으므로 null 을 반환한다", () => {
    expect(rankedRankSegmentNumber("PRO")).toBeNull();
  });
});

describe("rankedRankColor", () => {
  it("기존 색 매핑을 유지한다", () => {
    expect(rankedRankColor("BRONZE_1")).toBe("#C77545");
    expect(rankedRankColor("SILVER_2")).toBe("#9FAFC5");
    expect(rankedRankColor("GOLD_3")).toBe("#F2B93B");
    expect(rankedRankColor("DIAMOND_1")).toBe("#58D7E8");
    expect(rankedRankColor("MYTHIC_3")).toBe("#B83BFF");
    expect(rankedRankColor("LEGENDARY_2")).toBe("#FF3A3A");
  });

  it("MASTERS 와 PRO 는 같은 옐로우 톤을 사용한다", () => {
    expect(rankedRankColor("MASTERS_1")).toBe("#FFD447");
    expect(rankedRankColor("PRO")).toBe("#FFD447");
  });
});

describe("rankedRankLabel", () => {
  const bases: [string, string][] = [
    ["BRONZE", "브론즈"],
    ["SILVER", "실버"],
    ["GOLD", "골드"],
    ["DIAMOND", "다이아몬드"],
    ["MYTHIC", "신화"],
    ["LEGENDARY", "전설"],
    ["MASTERS", "마스터"],
  ];
  const segments: [string, string][] = [["1", "I"], ["2", "II"], ["3", "III"]];
  const cases = bases.flatMap(([base, ko]) =>
    segments.map(([n, roman]) => [`${base}_${n}`, `${ko} ${roman}`] as [string, string]),
  );

  it.each(cases)("%s 는 '%s' 이다", (rank, expected) => {
    expect(rankedRankLabel(rank as RankedRank)).toBe(expected);
  });

  it("PRO 는 '프로' 이다", () => {
    expect(rankedRankLabel("PRO")).toBe("프로");
  });
});
