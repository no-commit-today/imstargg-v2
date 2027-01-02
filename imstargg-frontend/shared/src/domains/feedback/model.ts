import type { FeedbackRating } from "@/domains/feedback/dto";

export const RATING_OPTIONS: { value: FeedbackRating; label: string }[] = [
  { value: "VERY_SATISFIED", label: "매우 만족" },
  { value: "SATISFIED", label: "만족" },
  { value: "NEUTRAL", label: "보통" },
  { value: "DISSATISFIED", label: "불만족" },
  { value: "VERY_DISSATISFIED", label: "매우 불만족" },
];

export const FEEDBACK_MAX_LENGTH = 2000;

export type FeedbackContentCheck =
  | { ok: true; content: string }
  | { ok: false; reason: "empty" | "tooLong" };

export function validateFeedbackContent(raw: string): FeedbackContentCheck {
  const content = raw.trim();
  if (content.length === 0) return { ok: false, reason: "empty" };
  if (content.length > FEEDBACK_MAX_LENGTH) return { ok: false, reason: "tooLong" };
  return { ok: true, content };
}
