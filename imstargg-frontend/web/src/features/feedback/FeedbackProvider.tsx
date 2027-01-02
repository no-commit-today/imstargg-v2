"use client";

import { useMemo, useState, type ReactNode } from "react";
import { FeedbackDialog } from "./FeedbackDialog";
import { FeedbackDialogContext } from "./useFeedbackDialog";

/** 루트 레이아웃이 감싼다. 대화상자는 한 곳에서만 그리고, 여는 쪽은 `useFeedbackDialog().open` 을 부른다. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const control = useMemo(() => ({ open: () => setIsOpen(true) }), []);

  return (
    <FeedbackDialogContext.Provider value={control}>
      {children}
      <FeedbackDialog open={isOpen} onOpenChange={setIsOpen} />
    </FeedbackDialogContext.Provider>
  );
}
