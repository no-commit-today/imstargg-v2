import { apiFetch } from "@/lib/http/client";
import type { FeedbackCreateRequest, FeedbackCreateResponse } from "@/domains/feedback/dto";

export function createFeedback(body: FeedbackCreateRequest): Promise<FeedbackCreateResponse> {
  return apiFetch<FeedbackCreateResponse>("/v1/feedback", { method: "POST", body });
}
