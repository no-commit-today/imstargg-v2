import { describe, it, expect } from "vitest";
import { formatNumber, formatPercent } from "@/lib/format";

describe("formatNumber", () => {
  it("uses ko-KR thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(0)).toBe("0");
  });
});

describe("formatPercent", () => {
  it("비율(0~1)을 소수 한 자리 퍼센트로", () => {
    expect(formatPercent(0.558)).toBe("55.8%");
    expect(formatPercent(0.6763719582074185)).toBe("67.6%");
    expect(formatPercent(1)).toBe("100.0%");
    expect(formatPercent(0)).toBe("0.0%");
  });
});
