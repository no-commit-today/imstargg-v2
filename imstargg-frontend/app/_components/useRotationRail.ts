"use client";

import { useCallback, useRef, type DragEvent, type FocusEvent, type MouseEvent, type PointerEvent } from "react";

/** 손가락을 떼고 미끄러짐이 멎은 뒤 다시 흐르기까지(ms). 마우스는 줄 밖으로 나가면 바로 흐른다. */
const RESUME_AFTER = 3000;
/** 이만큼 밀어야 미는 것이다(px). 그 안쪽은 누른 것이라 카드의 링크로 간다. */
const DRAG_FROM = 5;
/** 손가락을 이보다 오래 대고 있었으면 멈추려고 누른 것이다(ms). 떼어도 링크로 가지 않는다. */
const LONG_PRESS = 500;
/** 손을 뗀 때의 빠르기는 마지막 이만큼(ms)의 움직임으로 잰다. */
const SPEED_WINDOW = 100;
/** 미끄러지는 빠르기가 1/e 로 줄기까지(ms). iOS 의 스크롤과 같다. */
const GLIDE_DECAY = 325;
/** 이보다 느리면 멎은 것이다(px/ms). */
const GLIDE_END = 0.02;

type Press = { pointerId: number; mouse: boolean; dragging: boolean; startedAt: number; x: number; trail: { t: number; x: number }[] };

/**
 * 흐른 거리(px)를 `to` 가 정한 자리로 바꾼다. 같은 목록이 둘이라 양쪽으로 끝없이 이어진다. 움직임 줄이기라 흐르지 않으면 false.
 *
 * 자리는 움직임의 시각 하나에만 둔다. 스크롤과 나누어 두면 Chrome 이 되감은 자리를 다시 그리지 않아 카드가 흐른 만큼 튄다(2026-12-23).
 * 같은 까닭으로 흐르는 채로 부르지 않는다: 먼저 멈추고 부른다(`getAnimations` 가 멈춤을 반영한다).
 */
function flow(rail: HTMLElement, to: (flowed: number) => number): boolean {
  const lists = Array.from(rail.children);
  const motions = lists.flatMap((list) => list.getAnimations?.() ?? []);
  const width = lists[0]?.getBoundingClientRect().width ?? 0;
  if (motions.length === 0 || width === 0) return false;
  const { duration, delay = 0 } = motions[0].effect!.getComputedTiming();
  const flowed = (Math.max(0, Number(motions[0].currentTime) - delay) / Number(duration)) * width;
  const at = ((to(flowed) % width) + width) % width;
  for (const motion of motions) motion.currentTime = delay + (at / width) * Number(duration);
  return true;
}

/** 줄을 왼쪽으로 `by` px 더 흘린다(음수면 지나간 쪽). */
const flowBy = (rail: HTMLElement, by: number) => flow(rail, (flowed) => flowed + by);

/** 키보드 포커스가 간 카드가 줄 밖이면 그 카드를 시작선으로 데려온다. 흐른 만큼은 브라우저가 되돌리지 못한다. */
function revealFocus({ currentTarget: rail, target }: FocusEvent<HTMLElement>): void {
  const card = target.closest("li");
  const list = card?.parentElement;
  if (!card || !list || !target.matches(":focus-visible")) return;
  const gutter = Number.parseFloat(getComputedStyle(rail).paddingLeft) || 0;
  const { left, right } = rail.getBoundingClientRect();
  const at = card.getBoundingClientRect();
  if (at.left >= left + gutter && at.right <= right - gutter) return;
  // 지금 자리에서 재지 않는다: 소수점 오차로 0 아래가 되면 한 바퀴 끝으로 감긴다.
  flow(rail, () => at.left - list.getBoundingClientRect().left);
}

/** 손을 뗀 때의 빠르기(px/ms, 왼쪽으로 흐르는 쪽이 양수). 떼기 전에 멈춰 있었으면 0. */
function speedOf({ trail }: Press, releasedAt: number): number {
  const recent = trail.filter(({ t }) => releasedAt - t <= SPEED_WINDOW);
  const [first, last] = [recent[0], recent.at(-1)];
  return first && last && last.t > first.t ? (first.x - last.x) / (last.t - first.t) : 0;
}

/**
 * 흐르는 줄(`isg-nowrail`)을 손으로 다루기(DS README HomeStrip). 누르고 있으면 멈추고, 밀거나 끌면 양쪽으로 밀리고, 놓으면 그 자리에서
 * 다시 흐른다. 흐르는 것과 마우스를 올렸을 때 · 키보드 포커스의 멈춤은 CSS 가 맡는다. 손가락의 세로 밀기는 브라우저가 쪽을 민다(CSS `touch-action`).
 */
export function useRotationRail() {
  const press = useRef<Press | null>(null);
  /** 밀었거나 오래 눌렀거나 미끄러지는 줄을 잡았다: 뒤따르는 click 은 누른 것이 아니다. */
  const handled = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const gliding = useRef<number | undefined>(undefined);

  const stopWaiting = useCallback(() => {
    window.clearTimeout(timer.current);
    if (gliding.current !== undefined) cancelAnimationFrame(gliding.current);
    gliding.current = undefined;
  }, []);

  const attach = useCallback(
    (rail: HTMLElement | null) => {
      if (!rail) return;
      // 트랙패드의 옆 밀기. React 의 onWheel 은 passive 라 브라우저의 뒤로 가기를 막지 못한다.
      const onWheel = (e: WheelEvent) => {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && flowBy(rail, e.deltaX)) e.preventDefault();
      };
      rail.addEventListener("wheel", onWheel, { passive: false });
      return () => {
        rail.removeEventListener("wheel", onWheel);
        stopWaiting();
      };
    },
    [stopWaiting],
  );

  // 상태가 아니라 속성으로 바로 단다: 자리를 바꾸기 전에 멈춰 있어야 한다(flowBy).
  const resume = (rail: HTMLElement) => void delete rail.dataset.paused;
  const resumeLater = (rail: HTMLElement) => {
    timer.current = window.setTimeout(() => resume(rail), RESUME_AFTER);
  };
  const glide = (rail: HTMLElement, from: number) => {
    let speed = from;
    let last: number | undefined;
    const step = (now: number) => {
      const dt = now - (last ?? now);
      last = now;
      flowBy(rail, speed * dt);
      speed *= Math.exp(-dt / GLIDE_DECAY);
      if (Math.abs(speed) > GLIDE_END) {
        gliding.current = requestAnimationFrame(step);
        return;
      }
      gliding.current = undefined;
      resumeLater(rail);
    };
    gliding.current = requestAnimationFrame(step);
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (press.current || e.button !== 0) return;
    handled.current = gliding.current !== undefined;
    stopWaiting();
    e.currentTarget.dataset.paused = "true";
    press.current = {
      pointerId: e.pointerId,
      mouse: e.pointerType === "mouse",
      dragging: false,
      startedAt: e.timeStamp,
      x: e.clientX,
      trail: [{ t: e.timeStamp, x: e.clientX }],
    };
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (p?.pointerId !== e.pointerId) return;
    const rail = e.currentTarget;
    p.trail = [...p.trail.filter(({ t }) => e.timeStamp - t <= SPEED_WINDOW), { t: e.timeStamp, x: e.clientX }];
    if (!p.dragging) {
      if (Math.abs(e.clientX - p.x) < DRAG_FROM) return;
      p.dragging = true;
      handled.current = true;
      rail.setPointerCapture(e.pointerId);
    }
    const by = p.x - e.clientX;
    p.x = e.clientX;
    // 움직임 줄이기면 미는 줄이다. 손가락은 브라우저가 밀고, 마우스로 끄는 것만 옮겨 준다.
    if (!flowBy(rail, by) && p.mouse) rail.scrollLeft += by;
  };
  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    const p = press.current;
    if (p?.pointerId !== e.pointerId) return;
    press.current = null;
    const rail = e.currentTarget;
    if (p.mouse) {
      resume(rail);
      return;
    }
    if (e.timeStamp - p.startedAt > LONG_PRESS) handled.current = true;
    // 세로로 밀면 브라우저가 쪽을 밀며 가져간다(pointercancel): 미끄러지지 않는다.
    const speed = e.type === "pointerup" && p.dragging ? speedOf(p, e.timeStamp) : 0;
    if (Math.abs(speed) > GLIDE_END) glide(rail, speed);
    else resumeLater(rail);
  };

  return {
    ref: attach,
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
    // 끌지 않고 누른 채 위아래로 나가면 줄이 놓은 때를 모른다. 끄는 동안은 줄이 포인터를 잡고 있어 놓은 뒤에 온다.
    onPointerLeave: onPointerEnd,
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
      if (press.current && !press.current.mouse) e.preventDefault();
    },
    onFocus: revealFocus,
  };
}
