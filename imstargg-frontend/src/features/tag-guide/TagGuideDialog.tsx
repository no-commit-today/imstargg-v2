"use client";

import type { ReactElement } from "react";
import { CircleQuestionMark } from "lucide-react";
import { Dialog } from "@/ds/components";
import { TagGuide, type TagGuideKind } from "./TagGuide";

export type TagGuideDialogProps = {
  /** 여는 버튼 자리. 없으면 글자 버튼 '태그 찾는 법' 이다. */
  trigger?: ReactElement;
  /** 처음 보이는 쪽. 클럽 없음 화면에서만 club. */
  initialKind?: TagGuideKind;
};

/** 글자 버튼 하나로 열고 Dialog 안에 TagGuide 를 담는다(README TagGuide). 버튼 옆에 설명 문장을 두지 않는다. */
export function TagGuideDialog({ trigger, initialKind }: TagGuideDialogProps) {
  return (
    <Dialog
      title="태그 찾는 법"
      trigger={
        trigger ?? (
          <button className="isg-btn isg-btn--text" type="button">
            <CircleQuestionMark className="isg-icon" aria-hidden="true" />
            태그 찾는 법
          </button>
        )
      }
    >
      <TagGuide initialKind={initialKind} />
    </Dialog>
  );
}
