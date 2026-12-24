/** 이만큼 밀어야 미는 것이다(px). 그 안쪽은 누른 것이라 카드의 링크로 간다. */
const DRAG_FROM = 5;
/** 손가락을 이보다 오래 대고 있었으면 멈추려고 누른 것이다(ms). 떼어도 링크로 가지 않는다. */
const LONG_PRESS = 500;
/** 놓은 뒤 이 안에 오는 click 이 그 손짓의 것이다(ms). */
const CLICK_WITHIN = 500;
/** 손을 뗀 때의 빠르기는 마지막 이만큼(ms)의 움직임으로 잰다. */
const SPEED_WINDOW = 100;
/** 놓은 때와 제 빠르기의 차이가 1/e 로 줄기까지(ms). 한 화면을 넘겨 미끄러질 만큼 세게 밀면 더 빨리 준다. */
const GLIDE_DECAY = 325;
/** 제 빠르기와 이만큼(px/ms)도 다르지 않으면 돌아온 것이다. */
const SETTLED = 0.002;
/** 제 빠르기와 이보다 다르면(px/ms) 아직 미끄러지는 줄이다. 누른 것은 잡은 것이라 링크로 가지 않는다. */
const GLIDING = 0.1;

type Press = {
  id: number;
  x: number;
  y: number;
  startedAt: number;
  /** 미끄러지는 줄을 잡았다. */
  caught: boolean;
  dragging: boolean;
  trail: { t: number; x: number }[];
};

/** 줄의 움직임. 움직임 줄이기라 흐르지 않으면 null. */
function motionOf(rail: HTMLElement) {
  const lists = Array.from(rail.children);
  const motions = lists.flatMap((list) => list.getAnimations?.() ?? []);
  const width = lists[0]?.getBoundingClientRect().width ?? 0;
  if (motions.length === 0 || width === 0) return null;
  const { duration, delay = 0 } = motions[0].effect!.getComputedTiming();
  return { motions, width, duration: Number(duration), delay };
}

/**
 * 흐른 거리(px)를 `to` 가 정한 자리로 바꾼다. 같은 목록이 둘이라 양쪽으로 끝없이 이어진다. 흐르지 않는 줄이면 false.
 *
 * 자리는 움직임의 시각 하나에만 둔다. 스크롤과 나누어 두면 Chrome 이 되감은 자리를 다시 그리지 않아 카드가 흐른 만큼 튄다(2026-12-23).
 * 같은 까닭으로 흐르는 채로 부르지 않는다: 먼저 멈추고 부른다(`getAnimations` 가 멈춤을 반영한다).
 */
function flow(rail: HTMLElement, to: (flowed: number) => number): boolean {
  const motion = motionOf(rail);
  if (!motion) return false;
  const { motions, width, duration, delay } = motion;
  const flowed = (Math.max(0, Number(motions[0].currentTime) - delay) / duration) * width;
  const at = ((to(flowed) % width) + width) % width;
  for (const each of motions) each.currentTime = delay + (at / width) * duration;
  return true;
}

/** 줄을 왼쪽으로 `by` px 더 흘린다(음수면 지나간 쪽). */
const flowBy = (rail: HTMLElement, by: number) => flow(rail, (flowed) => flowed + by);

/** 키보드 포커스가 간 카드가 줄 밖이면 그 카드를 시작선으로 데려온다. 흐른 만큼은 브라우저가 되돌리지 못한다. */
function revealFocus(rail: HTMLElement, target: Element): void {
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
 * 다시 흐른다. 흐르는 것과 마우스를 올렸을 때 · 키보드 포커스의 멈춤은 CSS 가 맡는다. 줄의 `ref` 로 준다.
 *
 * 마우스는 포인터 이벤트로, 손가락은 터치 이벤트로 듣는다. iOS 의 손가락 포인터 이벤트는 세로로 조금만 흔들려도 취소된다(iPhone 녹화, 2026-12-24).
 * React 의 이벤트로 듣지 않는다: touchmove 를 막지 못하고(passive), WebKit 이 포인터를 붙잡을 때 보내는 이벤트를 줄 밖으로 나간 것으로 읽는다.
 */
export function attachRotationRail(rail: HTMLElement | null): (() => void) | undefined {
  if (!rail) return undefined;
  const listening = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) =>
    rail.addEventListener(type, listener, { ...options, signal: listening.signal });

  /** 누르고 있는 마우스. */
  let mouse: Press | null = null;
  /** 줄을 멈춘 손가락. 쪽을 밀거나 확대하려는 것으로 드러나면 놓아준다. */
  let finger: Press | null = null;
  let frame = 0;
  let glidingUntil = 0;
  /** 이때까지 오는 click 은 링크로 보내지 않는다. */
  let ignoreClickUntil = 0;

  // 상태가 아니라 속성으로 바로 단다: 자리를 바꾸기 전에 멈춰 있어야 한다(flow).
  const pause = () => {
    rail.dataset.paused = "true";
  };
  const resume = () => {
    delete rail.dataset.paused;
  };
  /** 줄이 스스로 흐르는 빠르기(px/ms). 마우스가 올라가 있거나 키보드 포커스가 있어 CSS 가 멈춰 두면 0. */
  const ownSpeed = () => {
    resume();
    const motion = motionOf(rail);
    const speed = motion && motion.motions[0].playState !== "paused" ? motion.width / motion.duration : 0;
    pause();
    return speed;
  };
  /**
   * 손을 놓은 빠르기(px/ms)에서 줄이 스스로 흐르는 빠르기로 서서히 이어 간다. 서 있다가 다시 떠나지 않는다(사람 지적 2026-12-24).
   * 간 거리를 지난 시간으로 바로 셈해, 화면 주사율이 달라도 같은 만큼 간다.
   */
  const coast = (from: number) => {
    const own = ownSpeed();
    const extra = from - own;
    // 처음 빠르기는 손과 같게 두고 줄어드는 시간을 줄인다: 놓는 순간 뚝 느려지지 않는다.
    const decay = Math.min(GLIDE_DECAY, rail.clientWidth / Math.abs(extra));
    const until = (rest: number) => Math.max(0, decay * Math.log(Math.abs(extra) / rest));
    const start = performance.now();
    const duration = until(SETTLED);
    glidingUntil = start + until(GLIDING);
    let gone = 0;
    const step = () => {
      const elapsed = Math.min(performance.now() - start, duration);
      const distance = own * elapsed + extra * decay * (1 - Math.exp(-elapsed / decay));
      flowBy(rail, distance - gone);
      gone = distance;
      if (elapsed < duration) frame = requestAnimationFrame(step);
      else resume();
    };
    frame = requestAnimationFrame(step);
  };

  const press = (id: number, x: number, y: number, t: number): Press => {
    const caught = performance.now() < glidingUntil;
    cancelAnimationFrame(frame);
    glidingUntil = 0;
    pause();
    return { id, x, y, startedAt: t, caught, dragging: false, trail: [{ t, x }] };
  };
  /** 손을 뗐다. 밀었거나 미끄러지는 줄을 잡았거나 멈추려고 누르고 있었으면(`held`) 누른 것이 아니다. */
  const released = (p: Press, held = false) => {
    if (p.dragging || p.caught || held) ignoreClickUntil = performance.now() + CLICK_WITHIN;
  };
  /** 누른 채 `x` 로 옮겼다. 줄이 흐르지 않으면 false. */
  const drag = (p: Press, x: number, t: number) => {
    const by = p.x - x;
    p.dragging = true;
    p.x = x;
    p.trail = [...p.trail.filter((at) => t - at.t <= SPEED_WINDOW), { t, x }];
    return { by, flowed: flowBy(rail, by) };
  };

  on("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    mouse = press(e.pointerId, e.clientX, e.clientY, e.timeStamp);
  });
  on("pointermove", (e) => {
    if (mouse?.id !== e.pointerId || (!mouse.dragging && Math.abs(e.clientX - mouse.x) < DRAG_FROM)) return;
    if (!mouse.dragging) rail.setPointerCapture(e.pointerId);
    const { by, flowed } = drag(mouse, e.clientX, e.timeStamp);
    // 움직임 줄이기면 미는 줄이다. 손가락은 브라우저가 밀고, 마우스로 끄는 것만 옮겨 준다.
    if (!flowed) rail.scrollLeft += by;
  });
  const releaseMouse = (e: PointerEvent) => {
    if (mouse?.id !== e.pointerId) return;
    released(mouse);
    mouse = null;
    resume();
  };
  on("pointerup", releaseMouse);
  on("pointercancel", releaseMouse);
  // 끌지 않고 누른 채 위아래로 나가면 줄이 놓은 때를 모른다. 끄는 동안은 줄이 포인터를 잡고 있어 놓은 때가 온다.
  on("pointerleave", (e) => {
    if (!mouse?.dragging) releaseMouse(e);
  });

  const touchOf = (e: TouchEvent) => Array.from(e.changedTouches).find(({ identifier }) => identifier === finger?.id);
  const letGo = (speed = 0) => {
    finger = null;
    coast(speed);
  };
  on(
    "touchstart",
    (e) => {
      if (e.touches.length > 1) {
        if (finger) letGo();
        return;
      }
      if (!motionOf(rail)) return;
      const { identifier, clientX, clientY } = e.changedTouches[0];
      finger = press(identifier, clientX, clientY, e.timeStamp);
    },
    { passive: true },
  );
  on(
    "touchmove",
    (e) => {
      const touch = touchOf(e);
      if (!finger || !touch) return;
      if (!finger.dragging) {
        const [x, y] = [Math.abs(touch.clientX - finger.x), Math.abs(touch.clientY - finger.y)];
        if (Math.max(x, y) < DRAG_FROM) return;
        if (y >= x) {
          letGo();
          return;
        }
      }
      // iOS 는 처음 움직일 때 막지 않으면 쪽 스크롤이 손가락을 가져간다. 막지 못하는 때(이미 스크롤 중)에도 줄은 따라간다.
      if (e.cancelable) e.preventDefault();
      drag(finger, touch.clientX, e.timeStamp);
    },
    { passive: false },
  );
  on("touchend", (e) => {
    if (!finger || !touchOf(e)) return;
    const p = finger;
    released(p, e.timeStamp - p.startedAt > LONG_PRESS);
    letGo(p.dragging ? speedOf(p, e.timeStamp) : 0);
  });
  on("touchcancel", (e) => {
    if (touchOf(e)) letGo();
  });

  // 트랙패드의 옆 밀기. 막지 않으면 브라우저가 뒤로 간다.
  on(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && flowBy(rail, e.deltaX)) e.preventDefault();
    },
    { passive: false },
  );
  on(
    "click",
    (e) => {
      // 키보드의 Enter 도 click 으로 온다(detail 0): 막지 않는다.
      if (e.detail === 0 || performance.now() >= ignoreClickUntil) return;
      ignoreClickUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
  // 링크와 그림을 끌어 옮기는 브라우저 동작이 줄을 끄는 것을 가로챈다.
  on("dragstart", (e) => e.preventDefault());
  // 손가락으로 누르고 있을 때의 링크 메뉴는 멈춰 보는 것을 가린다. 마우스 오른쪽 메뉴는 그대로다.
  on("contextmenu", (e) => {
    if (finger) e.preventDefault();
  });
  on("focusin", (e) => revealFocus(rail, e.target as Element));

  return () => {
    listening.abort();
    cancelAnimationFrame(frame);
  };
}
