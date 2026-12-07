export type FeedbackRating =
  | "VERY_SATISFIED"
  | "SATISFIED"
  | "NEUTRAL"
  | "DISSATISFIED"
  | "VERY_DISSATISFIED";

export interface FeedbackCreateRequest {
  rating: FeedbackRating;
  content: string;
}

export interface FeedbackCreateResponse {
  id: number;
}
