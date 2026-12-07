import type { RankedRank } from "@/domains/enums/rankedRank";
import { describe, expect, it } from "vitest";
import { rankedRankImagePath, rankedRankLabel, rankedRankSegmentNumber } from "@/domains/enums/rankedRank";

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

describe("rankedRankImagePath", () => {
  it("랭크 그림 경로는 소문자 이름의 png 이다", () => {
    expect(rankedRankImagePath("BRONZE_2")).toBe("/assets/ranked/bronze_2.png");
    expect(rankedRankImagePath("PRO")).toBe("/assets/ranked/pro.png");
  });
});
