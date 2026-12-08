import { describe, it, expect } from "vitest";
import { normalizeTag, stripHash, toUrlPath, isValidTag, isTagQuery, looksLikeBareTag } from "@/lib/tag";

describe("normalizeTag", () => {
  it.each([
    ["#88J8Q9RPV", "#88J8Q9RPV"],
    ["88J8Q9RPV", "#88J8Q9RPV"],
    ["%2388J8Q9RPV", "#88J8Q9RPV"],
    ["%2388j8q9rpv", "#88J8Q9RPV"],
    [" #88J8Q9RPV ", "#88J8Q9RPV"],
    // 주소로 들어온 앞 공백(%20)은 풀고 나서 한 번 더 다듬는다(/players/%20%23ABC).
    ["%20%2388J8Q9RPV", "#88J8Q9RPV"],
    ["%2388J8Q9RPV%20", "#88J8Q9RPV"],
  ])("normalizes %s -> %s", (input, expected) => {
    expect(normalizeTag(input)).toBe(expected);
  });
});

describe("stripHash", () => {
  it("removes leading hash", () => {
    expect(stripHash("#88J8Q9RPV")).toBe("88J8Q9RPV");
    expect(stripHash("88J8Q9RPV")).toBe("88J8Q9RPV");
    expect(stripHash("%2388J8Q9RPV")).toBe("88J8Q9RPV");
  });
});

describe("toUrlPath", () => {
  it("encodes hash as %23", () => {
    expect(toUrlPath("#88J8Q9RPV")).toBe("%2388J8Q9RPV");
    expect(toUrlPath("88J8Q9RPV")).toBe("%2388J8Q9RPV");
  });
});

describe("isValidTag", () => {
  it("accepts valid characters only", () => {
    expect(isValidTag("#88J8Q9RPV")).toBe(true);
    expect(isValidTag("88J8Q9RPV")).toBe(true);
  });
  it("인코딩된 앞뒤 공백은 태그 밖이다", () => {
    expect(isValidTag("%20%2388J8Q9RPV")).toBe(true);
  });
  it("게임 문자 집합(0289CGJLPQRUVY) 밖 영숫자는 잘못된 태그다(O 는 0 이 아니다)", () => {
    expect(isValidTag("#PO0L")).toBe(false);
    expect(isValidTag("%23PO0L")).toBe(false);
    expect(isValidTag("#P00L")).toBe(true);
  });
  it("rejects invalid characters", () => {
    expect(isValidTag("abc!")).toBe(false);
    expect(isValidTag("%23abc%20")).toBe(false);
    expect(isValidTag("#한글")).toBe(false);
    expect(isValidTag("##ABC")).toBe(false);
    expect(isValidTag("ABC?")).toBe(false);
    expect(isValidTag("")).toBe(false);
    expect(isValidTag("#")).toBe(false);
  });
});

describe("isTagQuery / looksLikeBareTag", () => {
  it("isTagQuery: 앞뒤 공백 뒤 # 로 시작", () => {
    expect(isTagQuery(" #2pp")).toBe(true);
    expect(isTagQuery("2PP")).toBe(false);
  });
  it("looksLikeBareTag", () => {
    expect(looksLikeBareTag("2p")).toBe(false);
    expect(looksLikeBareTag("2pp")).toBe(true);
    expect(looksLikeBareTag("2PPX")).toBe(false);
    expect(looksLikeBareTag("#2PPQ")).toBe(false);
  });
  it("normalizeTag 는 인코딩된 # 과 공백을 처리한다", () => {
    expect(normalizeTag("%232pp ")).toBe("#2PP");
  });
});
