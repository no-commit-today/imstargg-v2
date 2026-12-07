import { describe, it, expect } from "vitest";
import { normalizeTag, stripHash, toUrlPath, isValidTag, isTagQuery, looksLikeBareTag } from "@/lib/tag";

describe("normalizeTag", () => {
  it.each([
    ["#88J8Q9RPV", "#88J8Q9RPV"],
    ["88J8Q9RPV", "#88J8Q9RPV"],
    ["%2388J8Q9RPV", "#88J8Q9RPV"],
    ["%2388j8q9rpv", "#88J8Q9RPV"],
    [" #88J8Q9RPV ", "#88J8Q9RPV"],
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
  it("rejects invalid characters", () => {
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
