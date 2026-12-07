import { describe, expect, it } from "vitest";
import { diffPercentPoint, withoutUngraded } from "@/domains/statistics/compare";
import type { StatsTier } from "@/domains/statistics/tier";

describe("diffPercentPoint", () => {
  it("이벤트 승률과 전체 승률의 차를 %p 로 소수 한 자리까지 낸다", () => {
    expect(diffPercentPoint(0.553, 0.5)).toBe(5.3);
    expect(diffPercentPoint(0.45, 0.5)).toBe(-5);
  });

  it("반올림해 0 이 되는 작은 음수 차는 -0 이 아니라 0 이다(화면에 '−0.0%p' 가 나오지 않게)", () => {
    expect(diffPercentPoint(0.5, 0.5004)).toBe(0);
    expect(diffPercentPoint(0.5, 0.5)).toBe(0);
  });

  it("전체 승률이 없으면 null", () => {
    expect(diffPercentPoint(0.5, null)).toBeNull();
  });
});

describe("withoutUngraded", () => {
  it("tier 가 null 인 행만 뺀다", () => {
    const rows: { id: number; tier: StatsTier | null }[] = [
      { id: 1, tier: "S" },
      { id: 2, tier: null },
      { id: 3, tier: "D" },
    ];
    expect(withoutUngraded(rows).map((r) => r.id)).toEqual([1, 3]);
  });
});
