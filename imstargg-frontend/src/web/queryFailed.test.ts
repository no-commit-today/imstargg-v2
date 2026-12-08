import { describe, expect, it } from "vitest";
import { currentData, isFailed } from "./queryFailed";

const base = { data: undefined as number[] | undefined, isPlaceholderData: false, isError: false, isFetching: false, errorUpdateCount: 0 };

describe("isFailed", () => {
  it("값 없이 실패 상태면 참", () => {
    expect(isFailed({ ...base, isError: true, errorUpdateCount: 1 })).toBe(true);
  });

  it("값 없이 실패한 적 있는 쿼리를 다시 받는 동안도 참(오류 상태 · 단추가 남는다)", () => {
    expect(isFailed({ ...base, isFetching: true, errorUpdateCount: 1 })).toBe(true);
  });

  it("처음 받는 중 · 쉬는 중은 거짓", () => {
    expect(isFailed({ ...base, isFetching: true })).toBe(false);
    expect(isFailed(base)).toBe(false);
    expect(isFailed({ ...base, errorUpdateCount: 2 })).toBe(false);
  });

  it("실패 → 성공 뒤(errorUpdateCount 는 남는다) 다시 받는 동안은 값이 있어 거짓", () => {
    expect(isFailed({ ...base, data: [1], isFetching: true, errorUpdateCount: 1 })).toBe(false);
    expect(isFailed({ ...base, data: [1], isError: true, errorUpdateCount: 1 })).toBe(false);
  });

  it("앞 조건의 값(placeholder)은 값으로 치지 않는다", () => {
    expect(isFailed({ ...base, data: [1], isPlaceholderData: true, isFetching: true, errorUpdateCount: 1 })).toBe(true);
  });
});

describe("currentData", () => {
  it("보통은 값 그대로(조건을 바꾸는 중의 앞 표도)", () => {
    expect(currentData({ ...base, data: [1] })).toEqual([1]);
    expect(currentData({ ...base, data: [1], isPlaceholderData: true, isFetching: true })).toEqual([1]);
  });

  it("실패한 쿼리를 다시 받는 동안은 placeholder 를 보이지 않는다", () => {
    expect(currentData({ ...base, data: [1], isPlaceholderData: true, isFetching: true, errorUpdateCount: 1 })).toBeUndefined();
  });

  it("실제로 받은 값은 다시 받는 중에도 남는다", () => {
    expect(currentData({ ...base, data: [1], isFetching: true, errorUpdateCount: 1 })).toEqual([1]);
  });
});
