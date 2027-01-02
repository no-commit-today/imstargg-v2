import { describe, it, expect } from "vitest";
import { formatCompactNumber, formatNumber, formatPercent, formatPercentInt, percentInt } from "@/lib/format";

describe("formatNumber", () => {
  it("uses ko-KR thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(0)).toBe("0");
  });
});

describe("formatCompactNumber", () => {
  it.each([
    [0, "0"],
    [870, "870"],
    [999, "999"],
    [1000, "1.0K"],
    [58340, "58.3K"],
    [61050, "61.1K"], // 61.05 는 이진 소수로 61.0499… 라 toFixed 만 쓰면 61.0 이 된다
    [99949, "99.9K"],
    [99950, "100K"],
    [328713, "329K"],
    [999499, "999K"],
    [999500, "1.0M"],
    [1662074, "1.7M"],
  ])("%i 은 %s", (n, text) => {
    expect(formatCompactNumber(n)).toBe(text);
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

describe("percentInt · formatPercentInt", () => {
  it.each([
    [0.604, 60, "60%"],
    [2 / 3, 67, "67%"],
    [23 / 40, 57, "57%"], // 57.5 는 이진 소수로 57.49… 라 내려간다
    [null, null, "–"],
  ])("정수 퍼센트는 반올림한다: %s → %s · '%s'", (rate, percent, text) => {
    expect(percentInt(rate)).toBe(percent);
    expect(formatPercentInt(rate)).toBe(text);
  });
});
