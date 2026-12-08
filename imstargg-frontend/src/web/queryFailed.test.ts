import { describe, expect, it } from "vitest";
import { currentData, isFailed } from "./queryFailed";

describe("isFailed", () => {
  it("실패 상태면 참", () => {
    expect(isFailed({ isError: true, isFetching: false, errorUpdateCount: 1 })).toBe(true);
  });

  it("실패한 적 있는 쿼리를 다시 받는 동안도 참(오류 상태 · 단추가 남는다)", () => {
    expect(isFailed({ isError: false, isFetching: true, errorUpdateCount: 1 })).toBe(true);
  });

  it("처음 받는 중 · 받은 뒤 · 쉬는 중은 거짓", () => {
    expect(isFailed({ isError: false, isFetching: true, errorUpdateCount: 0 })).toBe(false);
    expect(isFailed({ isError: false, isFetching: false, errorUpdateCount: 0 })).toBe(false);
    expect(isFailed({ isError: false, isFetching: false, errorUpdateCount: 2 })).toBe(false);
  });
});

describe("currentData", () => {
  const base = { data: [1], isPlaceholderData: false, isError: false, isFetching: false, errorUpdateCount: 0 };

  it("보통은 값 그대로", () => {
    expect(currentData(base)).toEqual([1]);
    expect(currentData({ ...base, isPlaceholderData: true, isFetching: true })).toEqual([1]); // 조건을 바꾸는 중의 앞 표
  });

  it("실패한 쿼리를 다시 받는 동안은 앞 조건의 값(placeholder)을 보이지 않는다", () => {
    expect(currentData({ ...base, isPlaceholderData: true, isFetching: true, errorUpdateCount: 1 })).toBeUndefined();
  });

  it("실제로 받은 값은 다시 받는 중에도 남는다", () => {
    expect(currentData({ ...base, isFetching: true, errorUpdateCount: 1 })).toEqual([1]);
  });
});
