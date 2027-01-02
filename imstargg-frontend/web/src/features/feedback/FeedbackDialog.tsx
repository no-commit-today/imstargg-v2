"use client";

import { useId, useState } from "react";
import { Button, Dialog, FilterChips } from "@/ds/components";
import { useCreateFeedback } from "@/domains/feedback/queries";
import {
  FEEDBACK_MAX_LENGTH,
  RATING_OPTIONS,
  validateFeedbackContent,
} from "@/domains/feedback/model";
import type { FeedbackRating } from "@/domains/feedback/dto";

export type FeedbackDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * 닫으면 본문이 내려가 폼 상태(고른 만족도 · 쓴 글 · 결과 문구)가 모두 초기화된다.
 * 간격 · 글자 · 모서리는 디자인 시스템 값이다(`--spacing: 1px` 라 숫자가 곧 px): 묶음 사이 16(대화상자 안 TagGuide 와 같다),
 * 칸 안 8(칩 묶음 간격과 같다), 입력 칸은 검색 칸과 같은 모서리 12 · 안쪽 12 · 글자 16px(16 미만이면 iOS 가 확대한다).
 */
export function FeedbackDialog({ open, onOpenChange }: FeedbackDialogProps) {
  return (
    <Dialog title="의견 보내기" open={open} onOpenChange={onOpenChange}>
      <FeedbackForm onClose={() => onOpenChange(false)} />
    </Dialog>
  );
}

function FeedbackForm({ onClose }: { onClose: () => void }) {
  const textareaId = useId();
  const [rating, setRating] = useState<FeedbackRating | "">("");
  const [content, setContent] = useState("");
  const mutation = useCreateFeedback();

  const check = validateFeedbackContent(content);
  const sent = mutation.isSuccess;
  const canSend = rating !== "" && check.ok && !mutation.isPending;

  function send() {
    if (rating === "" || !check.ok || mutation.isPending) return;
    mutation.mutate({ rating, content: check.content });
  }

  return (
    <form
      className="flex flex-col gap-16"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <p aria-live="polite" className="isg-state__msg empty:hidden">
        {sent ? "의견을 보냈어요" : mutation.isError ? "의견을 보내지 못했어요" : null}
      </p>
      {sent ? (
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            닫기
          </Button>
        </div>
      ) : (
        <>
          <FilterChips
            label="만족도"
            value={rating}
            options={RATING_OPTIONS}
            onValueChange={setRating}
          />
          <div className="flex flex-col gap-8">
            <label htmlFor={textareaId} className="text-(length:--fs-body) leading-(--lh-body) font-semibold text-ink-2">
              의견
            </label>
            <textarea
              id={textareaId}
              required
              aria-describedby={`${textareaId}-count`}
              rows={6}
              maxLength={FEEDBACK_MAX_LENGTH}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full resize-y rounded-12 bg-fill-on-float p-12 text-[16px] leading-(--lh-body) text-ink"
            />
            <span id={`${textareaId}-count`} className="self-end text-(length:--fs-small) leading-(--lh-small) text-ink-3">
              {content.length.toLocaleString("en-US")} / {FEEDBACK_MAX_LENGTH.toLocaleString("en-US")}
            </span>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" busy={mutation.isPending} disabled={!canSend && !mutation.isPending}>
              보내기
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
