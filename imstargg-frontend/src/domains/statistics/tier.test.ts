import { describe, expect, it } from "vitest";
import { STATS_TIERS, parseBrawlerTier } from "@/domains/statistics/tier";

describe("STATS_TIERS", () => {
  it("S/A/B/C/D 5단계", () => {
    expect(STATS_TIERS).toEqual(["S", "A", "B", "C", "D"]);
  });
});

describe("parseBrawlerTier", () => {
  it("S~D 는 그 등급이다", () => {
    expect(parseBrawlerTier("S")).toBe("S");
    expect(parseBrawlerTier("D")).toBe("D");
  });
  it("소문자와 공백을 정규화한다", () => {
    expect(parseBrawlerTier(" a ")).toBe("A");
  });
  it("null·누락·모르는 문자열은 null 이다", () => {
    expect(parseBrawlerTier(null)).toBeNull();
    expect(parseBrawlerTier(undefined)).toBeNull();
    expect(parseBrawlerTier("F")).toBeNull();
    expect(parseBrawlerTier("")).toBeNull();
  });
});
