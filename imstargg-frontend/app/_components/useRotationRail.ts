"use client";

import { useCallback, useEffect, useRef, useState, type FocusEvent, type TouchEvent } from "react";

/** 손을 떼거나 밀기를 멈춘 뒤 다시 흐르기까지(ms). */
const RESUME_AFTER = 3000;

/** 흐르는 시각: 한 바퀴(lap) 가운데 지금까지 온 만큼(ran), ms. width 는 한 바퀴의 폭(목록 하나, px)이다. */
type RailTime = { ran: number; lap: number; width: number };

/**
 * 흐르는 시각을 `to` 가 정한 자리로 옮기고 스크롤을 0 으로 돌린다. 움직임 줄이기라 흐르지 않으면 아무것도 하지 않는다.
 * 줄이 간 거리는 움직임 하나로만 둔다: 밀린 채(scrollLeft) 다시 흐르면 한 바퀴 끝에서 줄이 튄다(DS README HomeStrip).
 */
function seek(rail: HTMLElement, to: (time: RailTime) => number): void {
  const lists = Array.from(rail.children);
  const animations = lists.flatMap((list) => list.getAnimations?.() ?? []);
  const width = lists[0]?.getBoundingClientRect().width ?? 0;
  if (width === 0 || animations.length === 0) return;
  for (const animation of animations) {
    const { duration, delay = 0 } = animation.effect!.getComputedTiming();
    const lap = Number(duration);
    const ran = Math.max(0, Number(animation.currentTime) - delay);
    animation.currentTime = delay + (to({ ran, lap, width }) % lap);
  }
  rail.scrollLeft = 0;
}

/** 민 만큼(scrollLeft)을 흐르는 시각에 더한다. 보이는 자리는 그대로다. */
function foldScroll(rail: HTMLElement): void {
  if (rail.scrollLeft === 0) return;
  seek(rail, ({ ran, lap, width }) => ran + (lap * rail.scrollLeft) / width);
}

/**
 * 키보드 포커스가 간 카드가 줄 밖이면 그 카드를 시작선으로 데려온다. 줄이 왼쪽으로 흐른 만큼은 스크롤로 되돌릴 수 없어
 * (scrollLeft 는 0 아래로 못 간다) 브라우저가 포커스를 보이는 자리로 옮기지 못한다.
 */
function revealFocus({ currentTarget: rail, target }: FocusEvent<HTMLElement>): void {
  const card = target.closest("li");
  const list = card?.parentElement;
  if (!card || !list || !target.matches(":focus-visible")) return;
  const gutter = Number.parseFloat(getComputedStyle(rail).paddingLeft) || 0;
  const { left, right } = rail.getBoundingClientRect();
  const at = card.getBoundingClientRect();
  if (at.left >= left + gutter && at.right <= right - gutter) return;
  const offset = at.left - list.getBoundingClientRect().left;
  seek(rail, ({ lap, width }) => (lap * offset) / width);
}

/**
 * 흐르는 줄(`isg-nowrail`)의 멈춤. 흐르는 것과 마우스 · 키보드 포커스의 멈춤은 CSS 가 맡고, 여기서는 셋을 더한다:
 * 멈춤 단추(`stopped`), 손을 대거나 미는 동안의 멈춤(손을 떼고 3초 뒤 그 자리에서 다시 흐른다), 포커스가 간 카드를 보이는 자리로.
 */
export function useRotationRail() {
  const railRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const touching = useRef(false);
  const [stopped, setStopped] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** 멈춘다. 손을 대고 있지 않으면 3초 뒤 다시 흐른다. */
  const hold = useCallback(() => {
    window.clearTimeout(timer.current);
    setHeld(true);
    if (touching.current) return;
    timer.current = window.setTimeout(() => {
      if (railRef.current) foldScroll(railRef.current);
      setHeld(false);
    }, RESUME_AFTER);
  }, []);

  // 밀기가 시작되면 pointercancel 이 와서 포인터 이벤트로는 손을 뗀 때를 알 수 없다. 마우스는 올려 둔 동안 CSS 가 멈춘다.
  const onTouch = useCallback(
    (e: TouchEvent) => {
      touching.current = e.touches.length > 0;
      hold();
    },
    [hold],
  );

  const toggle = useCallback(() => {
    // 다시 흐를 때도 멈춘 동안 민 자리에서 잇는다.
    if (stopped && railRef.current) foldScroll(railRef.current);
    setStopped(!stopped);
  }, [stopped]);

  return {
    stopped,
    toggle,
    railProps: {
      ref: railRef,
      "data-paused": stopped || held ? "true" : undefined,
      onTouchStart: onTouch,
      onTouchEnd: onTouch,
      onTouchCancel: onTouch,
      onFocus: revealFocus,
      // 스크롤을 0 으로 돌린 것도 scroll 로 온다: 밀린 것이 없으면 멈추지 않는다.
      onScroll: () => {
        if (railRef.current && railRef.current.scrollLeft !== 0) hold();
      },
    },
  };
}
