"use client";

import { useEffect, type RefObject } from "react";

/** 방향을 바꾼 자리에서 이만큼 넘게 내리면 숨는다. 쪽 맨 위에서 바의 제자리가 보이는 높이이기도 하다(DS `--topbar-h`). */
const HIDE_AFTER = 48;
/** 이만큼 올리면 나온다. */
const SHOW_AFTER = 8;

/** 지금 쪽의 스크롤 자리. 끝에서 튕기는 스크롤(iOS)이 방향으로 읽히지 않게 쪽 안으로 묶는다. */
function scrollPosition(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return Math.max(0, Math.min(window.scrollY, max));
}

/**
 * 744 미만 상단 바(DS AppHeader '붙고 숨는 것'): 아래로 읽으면 `data-hidden="true"` 를 달아 숨기고, 위로 올리거나 쪽 맨 위면 뗀다.
 * 스크롤마다 다시 그리지 않게 속성을 바로 고친다(보임과 숨음이 바뀔 때만). 744 이상에서는 CSS 가 이 속성을 보지 않는다.
 */
export function useHideOnScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let last = scrollPosition();
    // 방향을 바꾼 자리. 같은 방향으로 이어지는 동안은 그대로다.
    let turn = last;
    let goingDown = false;
    const onScroll = () => {
      const y = scrollPosition();
      if (y === last) return;
      const down = y > last;
      if (down !== goingDown) {
        goingDown = down;
        turn = last;
      }
      last = y;
      const header = ref.current;
      if (!header) return;
      const hidden = header.dataset.hidden === "true";
      if (hidden && (y <= HIDE_AFTER || turn - y >= SHOW_AFTER)) header.removeAttribute("data-hidden");
      else if (!hidden && y > HIDE_AFTER && y - turn > HIDE_AFTER) header.dataset.hidden = "true";
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ref]);
}
