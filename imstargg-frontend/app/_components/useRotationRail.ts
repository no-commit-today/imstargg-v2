"use client";

import { useEffect, useRef, useState, type DragEvent, type FocusEvent, type MouseEvent, type PointerEvent, type TouchEvent } from "react";

/** 손을 떼거나 밀기를 멈춘 뒤 다시 흐르기까지(ms). 마우스는 줄 밖으로 나가면 바로 흐른다. */
const RESUME_AFTER = 3000;
/** 이만큼 끌어야 끄는 것이다(px). 그 안쪽은 누른 것이라 카드의 링크로 간다. */
const DRAG_FROM = 5;
/** 이보다 오래 대고 있었으면 멈추려고 누른 것이다(ms). 떼어도 링크로 가지 않는다. */
const LONG_PRESS = 500;

/** 흐르는 움직임(두 벌이 같은 시각이다)과 한 바퀴의 폭(목록 하나, px). */
type Lap = { motions: Animation[]; duration: number; delay: number; width: number };

/** 움직임 줄이기라 흐르지 않으면 null. */
function lapOf(rail: HTMLElement): Lap | null {
  const lists = Array.from(rail.children);
  const motions = lists.flatMap((list) => list.getAnimations?.() ?? []);
  const width = lists[0]?.getBoundingClientRect().width ?? 0;
  if (motions.length === 0 || width === 0) return null;
  const { duration, delay = 0 } = motions[0].effect!.getComputedTiming();
  return { motions, duration: Number(duration), delay, width };
}

/** 줄이 왼쪽으로 흐른 거리(px). */
const flowed = ({ motions, duration, delay, width }: Lap) =>
  (Math.max(0, Number(motions[0].currentTime) - delay) / duration) * width;

function flowTo({ motions, duration, delay, width }: Lap, distance: number): void {
  for (const motion of motions) motion.currentTime = delay + ((distance % width) / width) * duration;
}

/**
 * 잡을 때: 흐른 거리를 스크롤로 옮긴다. 보이는 자리는 그대로다. 스크롤은 0 아래로 못 가 그대로 두면 지나간 쪽으로 밀리지 않는다.
 * 같은 목록이 둘이라 한 바퀴 뒤도 같은 그림이다: 앞이 좁으면 둘째 벌로 옮겨 앞뒤로 밀 자리를 둔다.
 */
function unfold(rail: HTMLElement): void {
  const lap = lapOf(rail);
  if (!lap) return;
  const distance = (rail.scrollLeft + flowed(lap)) % lap.width;
  flowTo(lap, 0);
  rail.scrollLeft = distance < (lap.width - rail.clientWidth) / 2 ? distance + lap.width : distance;
}

/** 놓을 때: 스크롤을 흐른 거리로 되돌린다. 밀린 채 흐르면 한 바퀴 끝에서 줄이 튄다. */
function fold(rail: HTMLElement): void {
  const lap = lapOf(rail);
  if (!lap) return;
  flowTo(lap, flowed(lap) + rail.scrollLeft);
  rail.scrollLeft = 0;
}

/**
 * 키보드 포커스가 간 카드가 줄 밖이면 그 카드를 시작선으로 데려온다. 흐른 만큼은 스크롤로 되돌릴 수 없어
 * 브라우저가 포커스를 보이는 자리로 옮기지 못한다.
 */
function revealFocus({ currentTarget: rail, target }: FocusEvent<HTMLElement>): void {
  const card = target.closest("li");
  const list = card?.parentElement;
  const lap = lapOf(rail);
  if (!card || !list || !lap || !target.matches(":focus-visible")) return;
  const gutter = Number.parseFloat(getComputedStyle(rail).paddingLeft) || 0;
  const { left, right } = rail.getBoundingClientRect();
  const at = card.getBoundingClientRect();
  if (at.left >= left + gutter && at.right <= right - gutter) return;
  flowTo(lap, at.left - list.getBoundingClientRect().left);
  rail.scrollLeft = 0;
}

/**
 * 흐르는 줄(`isg-nowrail`)을 손으로 다루기(DS README HomeStrip). 누르거나 마우스를 올리면 멈추고, 밀거나 끌면 양쪽으로 밀리고,
 * 놓으면 그 자리에서 다시 흐른다. 흐르는 것과 키보드 포커스의 멈춤은 CSS 가 맡는다.
 */
export function useRotationRail() {
  const railRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  /** 멈춰 있고 흐른 거리가 스크롤로 옮겨져 있다. */
  const holding = useRef(false);
  const hovered = useRef(false);
  /** 손가락을 댄 시각(이벤트 시각). 대지 않았으면 null. */
  const touchedAt = useRef<number | null>(null);
  const drag = useRef<{ x: number; from: number } | null>(null);
  /** 밀었거나 오래 눌렀다: 뒤따르는 click 은 누른 것이 아니다. */
  const handled = useRef(false);
  const [held, setHeld] = useState(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const hold = (rail: HTMLElement) => {
    window.clearTimeout(timer.current);
    if (holding.current) return;
    holding.current = true;
    unfold(rail);
    setHeld(true);
  };
  const release = (after: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (railRef.current) fold(railRef.current);
      holding.current = false;
      setHeld(false);
    }, after);
  };

  const onPointerEnter = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    hovered.current = true;
    hold(e.currentTarget);
  };
  // 끄는 동안은 줄이 포인터를 잡고 있어, 밖에서 놓은 뒤에 온다.
  const onPointerLeave = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    hovered.current = false;
    drag.current = null;
    release(0);
  };
  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag.current = { x: e.clientX, from: e.currentTarget.scrollLeft };
    handled.current = false;
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current || !(e.buttons & 1)) return;
    const rail = e.currentTarget;
    const by = e.clientX - drag.current.x;
    if (!handled.current) {
      if (Math.abs(by) < DRAG_FROM) return;
      handled.current = true;
      rail.setPointerCapture(e.pointerId);
    }
    const to = drag.current.from - by;
    const width = lapOf(rail)?.width;
    // 흐르는 줄은 끝없이 이어진다. 움직임 줄이기면 한 벌뿐이라 끝에서 멈춘다.
    rail.scrollLeft = width ? ((to % width) + width) % width : to;
  };
  const endDrag = () => {
    drag.current = null;
  };

  // 손가락의 밀기는 브라우저에 맡긴다. 밀기가 시작되면 pointercancel 이 와서 포인터 이벤트로는 손을 뗀 때를 알 수 없다.
  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchedAt.current ??= e.timeStamp;
    handled.current = false;
    hold(e.currentTarget);
  };
  const onTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (e.touches.length > 0) return;
    handled.current = touchedAt.current !== null && e.timeStamp - touchedAt.current > LONG_PRESS;
    touchedAt.current = null;
    release(RESUME_AFTER);
  };

  return {
    ref: railRef,
    "data-paused": held ? "true" : undefined,
    onPointerEnter,
    onPointerLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onTouchStart,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
    onClickCapture: (e: MouseEvent) => {
      // 키보드의 Enter 도 click 으로 온다(detail 0): 막지 않는다.
      if (!handled.current || e.detail === 0) return;
      handled.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    // 링크와 그림을 끌어 옮기는 브라우저 동작이 줄을 끄는 것을 가로챈다.
    onDragStart: (e: DragEvent) => e.preventDefault(),
    // 손가락으로 누르고 있을 때의 링크 메뉴는 멈춰 보는 것을 가린다. 마우스 오른쪽 메뉴는 그대로다.
    onContextMenu: (e: MouseEvent) => {
      if (touchedAt.current !== null) e.preventDefault();
    },
    onFocus: revealFocus,
    // 손을 뗀 뒤 미끄러지는 동안에도, 브라우저가 스스로 민 때(쪽 안 찾기)에도 멈춘 뒤 3초를 센다.
    onScroll: ({ currentTarget: rail }: { currentTarget: HTMLElement }) => {
      if (rail.scrollLeft === 0 || hovered.current || touchedAt.current !== null) return;
      hold(rail);
      release(RESUME_AFTER);
    },
  };
}
