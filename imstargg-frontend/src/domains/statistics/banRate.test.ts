import { describe, expect, it } from "vitest";
import { compareBanRate, hasBanRate } from "./banRate";

describe("hasBanRate", () => {
  it("하나라도 값이 있으면 참, 모두 null 이거나 비면 거짓", () => {
    expect(hasBanRate([{ banRate: null }, { banRate: 0 }])).toBe(true);
    expect(hasBanRate([{ banRate: null }, { banRate: null }])).toBe(false);
    expect(hasBanRate([])).toBe(false);
  });
});

describe("compareBanRate", () => {
  it("null 은 방향과 상관없이 뒤", () => {
    expect(compareBanRate(null, 0.1, -1)).toBeGreaterThan(0);
    expect(compareBanRate(null, 0.1, 1)).toBeGreaterThan(0);
    expect(compareBanRate(0.1, null, 1)).toBeLessThan(0);
    expect(compareBanRate(0.1, null, -1)).toBeLessThan(0);
    expect(compareBanRate(null, null, -1)).toBe(0);
  });

  it("값끼리는 방향을 따른다", () => {
    expect(compareBanRate(0.6, 0.3, -1)).toBeLessThan(0);
    expect(compareBanRate(0.6, 0.3, 1)).toBeGreaterThan(0);
  });
});
