import { describe, expect, it } from "vitest";
import { RATING_OPTIONS, validateFeedbackContent } from "@/domains/feedback/model";

describe("validateFeedbackContent", () => {
  it("공백뿐이면 empty", () => {
    expect(validateFeedbackContent("  ")).toEqual({ ok: false, reason: "empty" });
  });

  it("2,001자면 tooLong", () => {
    expect(validateFeedbackContent("가".repeat(2001))).toEqual({ ok: false, reason: "tooLong" });
  });

  it("2,000자까지는 통과", () => {
    const content = "가".repeat(2000);
    expect(validateFeedbackContent(content)).toEqual({ ok: true, content });
  });

  it("앞뒤 공백을 지운다", () => {
    expect(validateFeedbackContent(" 좋아요 ")).toEqual({ ok: true, content: "좋아요" });
  });
});

describe("RATING_OPTIONS", () => {
  it("다섯 단계가 만족 순으로 있고 이모지가 없다", () => {
    expect(RATING_OPTIONS.map((o) => o.value)).toEqual([
      "VERY_SATISFIED",
      "SATISFIED",
      "NEUTRAL",
      "DISSATISFIED",
      "VERY_DISSATISFIED",
    ]);
    expect(RATING_OPTIONS.map((o) => o.label)).toEqual([
      "매우 만족",
      "만족",
      "보통",
      "불만족",
      "매우 불만족",
    ]);
  });
});
