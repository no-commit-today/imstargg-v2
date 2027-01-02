"use client";

import { createContext, useContext } from "react";

export type FeedbackDialogControl = { open: () => void };

export const FeedbackDialogContext = createContext<FeedbackDialogControl | null>(null);

/** 피드백 대화상자를 연다. `FeedbackProvider` 안에서만 쓴다. */
export function useFeedbackDialog(): FeedbackDialogControl {
  const control = useContext(FeedbackDialogContext);
  if (!control) throw new Error("useFeedbackDialog 는 FeedbackProvider 안에서만 쓸 수 있어요");
  return control;
}
