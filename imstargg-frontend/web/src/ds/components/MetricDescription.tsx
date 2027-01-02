"use client";

import { useState } from "react";
import { Tooltip } from "radix-ui";
import { CircleQuestionMark } from "lucide-react";

/** 스쳐 지나갈 때는 뜨지 않게 기다리는 시간(ms). */
const OPEN_DELAY = 150;

export type MetricDescriptionProps = {
  /** 지표 이름. 물음표의 접근 이름이 "픽률 설명" 이 된다. */
  metric: string;
  /** 뜨는 한두 문장. */
  text: string;
};

/**
 * 지표 이름 바로 뒤의 물음표(README MetricDescription): 마우스를 얹거나, 포커스가 오거나, 손가락으로 누르면 아래에 설명이 뜬다.
 * 나가거나 다른 곳을 누르거나 Esc · 스크롤이면 닫힌다. 정렬 버튼 안에 넣지 않고 뒤에 둔다: 눌러도 정렬되지 않는다.
 */
export function MetricDescription({ metric, text }: MetricDescriptionProps) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Provider delayDuration={OPEN_DELAY}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger
          className="isg-metric-btn"
          type="button"
          aria-label={`${metric} 설명`}
          data-open={open ? "true" : undefined}
          // Radix 의 툴팁은 손가락으로 열리지 않고, 누르면 닫는다. 누른 것은 보려는 것이라 연다.
          onClick={(e) => {
            e.preventDefault();
            setOpen(true);
          }}
        >
          <CircleQuestionMark className="isg-icon" aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="isg-metric-desc isg-float" side="bottom" sideOffset={4} collisionPadding={16} style={{ zIndex: 50 }}>
            {text}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
