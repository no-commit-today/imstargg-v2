import { describe, expect, it } from "vitest";
import { hasFinalConsonant } from "./korean";

describe("hasFinalConsonant", () => {
  it("한글은 종성으로 가른다", () => {
    expect(hasFinalConsonant("팸")).toBe(true);
    expect(hasFinalConsonant("콜트")).toBe(false);
    expect(hasFinalConsonant(" 엘 프리모 ")).toBe(false);
  });
  it("숫자는 읽는 소리로 가른다(영 일 삼 육 칠 팔은 받침)", () => {
    expect(["0", "1", "3", "6", "7", "8"].map(hasFinalConsonant)).toEqual([true, true, true, true, true, true]);
    expect(["2", "4", "5", "9"].map(hasFinalConsonant)).toEqual([false, false, false, false]);
  });
  it("그 밖의 글자와 빈 글자는 받침이 없다", () => {
    expect(hasFinalConsonant("SHELLY")).toBe(false);
    expect(hasFinalConsonant("")).toBe(false);
  });
});
