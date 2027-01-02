"use client";

import type { ComponentPropsWithoutRef } from "react";
import { useFeedbackDialog } from "@/features/feedback/useFeedbackDialog";

type FeedbackButtonProps = Omit<ComponentPropsWithoutRef<"button">, "type" | "onClick">;

/**
 * 피드백 대화상자를 여는 버튼(하단 메뉴 · 소개의 '의견 보내기'). 모양은 부르는 쪽 클래스가 정한다.
 * 대화상자는 루트 레이아웃의 FeedbackProvider 가 한 곳에서 그린다.
 */
export function FeedbackButton(props: FeedbackButtonProps) {
  const { open } = useFeedbackDialog();
  return <button {...props} type="button" aria-haspopup="dialog" onClick={open} />;
}
