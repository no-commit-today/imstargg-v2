import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { RotationEvent } from "@/domains/event/model";
import type { TopBrawler } from "@/domains/statistics/brawlerRows";
import { hydrateAt } from "../../tests/setup/hydrateAt";
import { RotationStrip } from "./RotationStrip";
import { TopBrawlerStrip } from "./TopBrawlerStrip";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

const MIN = 60_000;
const HOUR = 60 * MIN;
/** 그린 뒤 브라우저 시각으로 바뀌는 사이(몇 ms)에 큰 단위가 내려가지 않게 둔 여유. */
const SLACK = 30_000;

const rot = (id: number, map: string, endMs: number, mode: RotationEvent["event"]["mode"]): RotationEvent => ({
  event: { id, mode, mapName: map, mapImageUrl: null },
  startTime: new Date(endMs - 24 * HOUR).toISOString(),
  endTime: new Date(endMs).toISOString(),
});
const BALL = { id: 5, name: "브롤볼", iconImageUrl: "https://cdn.test/mode/5.webp", resultType: "RESULT", colorKey: "brawl-ball" } as const;
const BASKET = { id: 22, name: "바스켓 브롤", iconImageUrl: null, resultType: "RESULT", colorKey: null } as const;

const TOP: TopBrawler[] = [
  {
    brawler: { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: "https://cdn.test/p/1.webp", pinImageUrl: null },
    tier: "S",
    winRate: 0.558,
  },
  {
    brawler: { id: 16000016, name: "팸", rarity: "EPIC", role: "SUPPORT", portraitImageUrl: null, pinImageUrl: null },
    tier: "A",
    winRate: 0.5,
  },
];

beforeEach(() => {
  linkStatus.pending = false;
});
afterEach(() => vi.unstubAllEnvs());

describe("지금 진행 중", () => {
  it("카드마다 맵 이름 · 모드 이름 · 남은 시간이 있고 이벤트 상세로 간다. 색을 정하지 않은 모드는 data-mode 가 없다", () => {
    const now = Date.now();
    render(
      <RotationStrip
        rotation={[rot(1, "인기 급증", now + 8 * HOUR + SLACK, BALL), rot(2, "역전", now + 48 * MIN + SLACK, BASKET), rot(3, "새 맵", now + HOUR + SLACK, null)]}
        renderedAt={now}
      />,
    );
    const strip = screen.getByRole("region", { name: "지금 진행 중" });
    expect(within(strip).getByRole("link", { name: "이벤트 전체" })).toHaveAttribute("href", "/events");
    const cards = within(within(strip).getByRole("list")).getAllByRole("link");
    expect(cards.map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("data-mode")])).toEqual([
      ["/events/1", "인기 급증브롤볼 · 8시간 남음", "brawl-ball"],
      ["/events/2", "역전바스켓 브롤 · 48분 남음", null],
      ["/events/3", "새 맵이벤트 · 1시간 남음", null],
    ]);
  });

  it("끝난 이벤트는 남은 시간 없이 모드 이름만 보인다", () => {
    const now = Date.now();
    render(<RotationStrip rotation={[rot(1, "인기 급증", now - MIN, BALL)]} renderedAt={now} />);
    expect(screen.getByRole("link", { name: /인기 급증/ })).toHaveTextContent("인기 급증브롤볼");
    // 744 미만에서도 작은 줄이 비지 않게 화면 밖으로 빼지 않는다.
    expect(screen.getByText("브롤볼")).not.toHaveClass("isg-sr");
    expect(screen.queryByText(/남음|종료/)).toBeNull();
  });

  it("CDN 에 남은 HTML 도 수화가 어긋나지 않고, 붙은 뒤 브라우저 시각으로 바뀐다", async () => {
    const serverAt = Date.parse("2026-12-23T09:00:00Z");
    const { container, serverHtml, errors } = await hydrateAt(
      () => <RotationStrip rotation={[rot(1, "인기 급증", serverAt + 48 * MIN, BALL)]} renderedAt={serverAt} />,
      serverAt,
      serverAt + 2 * MIN,
    );
    expect(serverHtml).toContain("48분 남음");
    expect(container).toHaveTextContent("46분 남음");
    expect(errors).toEqual([]);
  });
});

describe("지금 진행 중 — 흐르는 줄", () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => rot(i + 1, `맵 ${i + 1}`, Date.now() + (i + 1) * HOUR, BALL));
  const renderRail = (count = 5) => {
    const { container } = render(<RotationStrip rotation={many(count)} renderedAt={Date.now()} />);
    return { container, rail: container.querySelector<HTMLElement>(".isg-nowrail")! };
  };
  const paused = (rail: HTMLElement) => rail.dataset.paused === "true";

  /**
   * jsdom 은 배치도 CSS 움직임도 없다: 카드 다섯(200px)이 한 바퀴 1000px · 10초로 흐르고, 줄이 `flowed` px 흘러간 때로 둔다.
   * 돌려주는 함수는 지금 흐른 거리다. 화면에 맞게 그려지는지는 home.spec 이 찍은 그림으로 본다.
   */
  function layOut(rail: HTMLElement, flowed: number, { heldByCss = false } = {}) {
    const DELAY = 2000;
    const motions = Array.from(rail.children, (list) => {
      const motion = {
        time: DELAY + flowed * 10,
        effect: { getComputedTiming: () => ({ duration: 10_000, delay: DELAY }) },
        get playState() {
          return heldByCss || paused(rail) ? "paused" : "running";
        },
        get currentTime() {
          return this.time;
        },
        // 흐르는 채로 자리를 바꾸면 Chrome 이 그 자리를 그리지 않는 일이 있다: 늘 먼저 멈춘다(마우스 · 키보드의 멈춤은 CSS 라 여기서 못 본다).
        set currentTime(time: number) {
          if (pressing) expect(paused(rail)).toBe(true);
          this.time = time;
        },
      };
      Object.assign(list, { getAnimations: () => [motion] });
      list.getBoundingClientRect = () => new DOMRect(-flowed, 0, 1000, 68);
      return motion;
    });
    let pressing = false;
    for (const type of ["pointerdown", "touchstart"]) rail.addEventListener(type, () => (pressing = true), true);
    rail.setPointerCapture = vi.fn();
    Object.defineProperty(rail, "clientWidth", { value: 400 });
    return () => {
      expect(motions[1].currentTime).toBe(motions[0].currentTime);
      expect(rail.scrollLeft).toBe(0);
      return Math.round((motions[0].currentTime - DELAY) / 10);
    };
  }
  const mouse = { pointerType: "mouse", button: 0, buttons: 1, pointerId: 1 };
  type TouchType = "touchstart" | "touchmove" | "touchend" | "touchcancel";
  /**
   * 손가락 하나. 실제로는 카드 안의 글자에 닿는다. 빠르기는 이벤트의 시각으로 센다. 브라우저의 동작을 막지 않았으면 true.
   * jsdom 에는 Touch 가 없어 쓰는 값만 넣는다.
   */
  function touchAt(rail: HTMLElement, type: TouchType, timeStamp: number, clientX: number, clientY = 20, init: EventInit & { fingers?: number } = {}) {
    const { fingers = 1, cancelable = true } = init;
    const touch = { identifier: 7, clientX, clientY };
    const event = new Event(type, { bubbles: true, cancelable });
    const lifted = type === "touchend" || type === "touchcancel";
    Object.defineProperty(event, "timeStamp", { value: timeStamp });
    Object.assign(event, { changedTouches: [touch], touches: lifted ? [] : Array.from({ length: fingers }, (_, i) => ({ ...touch, identifier: 7 + i })) });
    return fireEvent(rail.querySelector(".isg-now__name")!, event);
  }
  /** 왼쪽으로 `px` 를 `ms` 동안 고르게 밀고 바로 뗀다. */
  function flick(rail: HTMLElement, px: number, ms: number, from = 1000) {
    touchAt(rail, "touchstart", from, 300);
    const steps = 5;
    for (let i = 1; i <= steps; i++) touchAt(rail, "touchmove", from + (ms * i) / steps, 300 - (px * i) / steps);
    touchAt(rail, "touchend", from + ms + 5, 300 - px);
  }
  /** 링크로 가는 click 이면 true. jsdom 은 쪽을 옮기지 못하므로 가기 직전에 막는다. */
  function clickGoes(rail: HTMLElement, init: MouseEventInit = { detail: 1 }) {
    let goes = false;
    const stop = (e: Event) => {
      goes = !e.defaultPrevented;
      e.preventDefault();
    };
    window.addEventListener("click", stop, { once: true });
    fireEvent.click(within(rail).getAllByRole("link")[0], init);
    window.removeEventListener("click", stop);
    return goes;
  }

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("넷까지는 흐르지 않는다: 카드 한 벌이다", () => {
    const { container, rail } = renderRail(4);
    expect(rail).toBeNull();
    expect(container.querySelectorAll(".isg-now")).toHaveLength(1);
  });

  it("다섯부터는 같은 카드를 두 벌 잇되, 화면 낭독기와 키보드에는 한 벌만 있다", () => {
    const { rail } = renderRail(5);
    const [first, copy] = Array.from(rail.children) as HTMLElement[];
    expect(rail.children).toHaveLength(2);
    expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(5);
    expect(copy).toHaveAttribute("aria-hidden", "true");
    const links = (ul: HTMLElement) => Array.from(ul.querySelectorAll("a"));
    expect(links(copy).map((a) => a.getAttribute("href"))).toEqual(links(first).map((a) => a.getAttribute("href")));
    for (const a of links(copy)) expect(a).toHaveAttribute("tabindex", "-1");
    // 한 바퀴의 시간이 이벤트 수를 따른다(CSS).
    for (const ul of [first, copy]) expect(ul.style.getPropertyValue("--n")).toBe("5");
    // 멈춤은 줄이 스스로 맡는다(사람 결정 2026-12-23): 단추를 두지 않는다.
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("그림은 두 벌 모두 미리 받는다: 줄 밖에서 들어오는 카드의 그림 칸이 비지 않는다", () => {
    const { rail } = renderRail();
    const images = Array.from(rail.querySelectorAll("img"));
    expect(images).toHaveLength(10);
    for (const img of images) expect(img).toHaveAttribute("loading", "eager");
  });

  it("마우스를 올리고 내리는 것만으로는 자리를 건드리지 않는다: 멈춤은 CSS 가 맡는다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    fireEvent.pointerEnter(rail, mouse);
    fireEvent.pointerMove(rail, { ...mouse, buttons: 0, clientX: 300 });
    fireEvent.pointerLeave(rail, mouse);
    expect(at()).toBe(500);
    expect(paused(rail)).toBe(false);
  });

  it.each([
    ["왼쪽으로 끌면 다음 이벤트로", -150, 650],
    ["오른쪽으로 끌면 지나간 이벤트로", 150, 350],
    ["처음을 넘으면 끝에서 이어진다", 600, 900],
  ])("마우스로 끈다: %s", (_, by, flowed) => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    fireEvent.pointerDown(rail, { ...mouse, clientX: 200 });
    expect(paused(rail)).toBe(true);
    fireEvent.pointerMove(rail, { ...mouse, clientX: 200 + by });
    expect(at()).toBe(flowed);
    // 줄 밖에서 놓아도 끝까지 받는다.
    expect(rail.setPointerCapture).toHaveBeenCalledWith(1);
    fireEvent.pointerUp(rail, { ...mouse, buttons: 0 });
    expect(paused(rail)).toBe(false);
    fireEvent.pointerMove(rail, { ...mouse, buttons: 0, clientX: 0 });
    expect(at()).toBe(flowed);
  });

  it("누른 채 끌지 않고 줄 밖으로 나가면 놓은 것으로 본다", () => {
    const { rail } = renderRail();
    layOut(rail, 500);
    fireEvent.pointerDown(rail, { ...mouse, clientX: 200 });
    fireEvent.pointerLeave(rail, mouse);
    expect(paused(rail)).toBe(false);
  });

  // WebKit 은 포인터를 줄에 붙잡을 때 카드에 pointerout 을 보내면서 어디로 갔는지(relatedTarget)를 비워 둔다. React 는 그것을 창 밖으로 나간 것으로
  // 읽어 줄에 onPointerLeave 를 부른다: 첫 움직임만 밀리고 얼어붙었다(iPhone 녹화, 2026-12-24).
  it("끄는 동안 카드에서 나갔다는 이벤트가 와도 끝까지 밀린다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    const card = rail.querySelector(".isg-now__name")!;
    fireEvent.pointerDown(card, { ...mouse, clientX: 200 });
    fireEvent.pointerMove(card, { ...mouse, clientX: 180 });
    fireEvent.pointerOut(card, { ...mouse, relatedTarget: null });
    fireEvent.pointerLeave(rail, { ...mouse, relatedTarget: null });
    fireEvent.pointerMove(rail, { ...mouse, clientX: 100 });
    expect(at()).toBe(600);
    expect(paused(rail)).toBe(true);
    fireEvent.pointerUp(rail, { ...mouse, buttons: 0 });
    expect(paused(rail)).toBe(false);
  });

  it("끌고 놓은 것은 누른 것이 아니다. 조금 흔들린 것은 누른 것이고, Enter 는 늘 간다", () => {
    const { rail } = renderRail();
    layOut(rail, 500);
    const press = (by: number) => {
      fireEvent.pointerDown(rail, { ...mouse, clientX: 200 });
      fireEvent.pointerMove(rail, { ...mouse, clientX: 200 + by });
      fireEvent.pointerUp(rail, { ...mouse, buttons: 0 });
    };
    press(3);
    expect(clickGoes(rail)).toBe(true);
    press(-40);
    expect(clickGoes(rail, { detail: 0 })).toBe(true);
    expect(clickGoes(rail)).toBe(false);
    // 막는 것은 한 번뿐이다.
    expect(clickGoes(rail)).toBe(true);
  });

  it("트랙패드로 옆으로 밀면 줄이 밀리고, 위아래로 굴리면 쪽에 맡긴다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    expect(fireEvent.wheel(rail, { deltaX: 80, deltaY: 10 })).toBe(false);
    expect(at()).toBe(580);
    expect(fireEvent.wheel(rail, { deltaX: 10, deltaY: 80 })).toBe(true);
    expect(at()).toBe(580);
  });

  /** 200ms 마다 줄이 왼쪽으로 간 거리. 제 빠르기는 1000px / 10초라 20px 이다. 그 안의 프레임이 12개나 13개라 2px 까지 다르다. */
  const paces = (at: () => number, count: number) =>
    Array.from({ length: count }, () => {
      const from = at();
      act(() => vi.advanceTimersByTime(200));
      return at() - from;
    });

  it("손을 대고 있는 동안은 멈추고, 떼면 서 있지 않고 서서히 제 빠르기로 돌아간다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    touchAt(rail, "touchstart", 1000, 200);
    act(() => vi.advanceTimersByTime(10_000));
    expect(paused(rail)).toBe(true);
    touchAt(rail, "touchmove", 1200, 260);
    expect(at()).toBe(440);
    // 멈춘 채 있다가 떼면 미끄러지지 않는다.
    touchAt(rail, "touchend", 1500, 260);
    const moved = paces(at, 5);
    expect(moved[0]).toBeGreaterThan(0);
    expect(moved[0]).toBeLessThan(10);
    for (let i = 1; i < moved.length; i++) expect(moved[i]).toBeGreaterThanOrEqual(moved[i - 1] - 2);
    expect(moved.at(-1)).toBeGreaterThanOrEqual(18);
    expect(moved.at(-1)).toBeLessThanOrEqual(20);
    act(() => vi.advanceTimersByTime(500));
    expect(paused(rail)).toBe(false);
  });

  it("밀던 손을 떼면 그 빠르기로 미끄러지다, 멎지 않고 제 빠르기로 이어진다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    flick(rail, 40, 80);
    expect(at()).toBe(540);
    // 0.5px/ms 로 놓았다. 놓은 바로 다음 프레임부터 움직인다.
    act(() => vi.advanceTimersByTime(17));
    expect(at()).toBeGreaterThanOrEqual(547);
    const moved = paces(at, 8);
    for (let i = 1; i < moved.length; i++) expect(moved[i]).toBeLessThanOrEqual(moved[i - 1] + 2);
    // 서는 때가 없다. 흐르는 만큼을 빼면 (0.5 - 0.1) × 325 = 130px 쯤을 미끄러진다.
    expect(moved.at(-1)).toBeGreaterThanOrEqual(18);
    expect(at() - 540 - 1617 / 10).toBeGreaterThan(120);
    expect(at() - 540 - 1617 / 10).toBeLessThan(135);
    act(() => vi.advanceTimersByTime(500));
    expect(paused(rail)).toBe(false);
  });

  it("지나간 쪽으로 밀면 느려졌다가 돌아서서 다시 왼쪽으로 흐른다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    flick(rail, -40, 80);
    expect(at()).toBe(460);
    const moved = paces(at, 9);
    expect(moved[0]).toBeLessThan(-40);
    for (let i = 1; i < moved.length; i++) expect(moved[i]).toBeGreaterThanOrEqual(moved[i - 1] - 2);
    expect(moved.at(-1)).toBeGreaterThanOrEqual(18);
    act(() => vi.advanceTimersByTime(500));
    expect(paused(rail)).toBe(false);
  });

  it("아무리 세게 밀어도 놓은 뒤에는 한 화면 폭까지만 미끄러진다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 0);
    flick(rail, 250, 50);
    expect(at()).toBe(250);
    // 5px/ms 로 놓았다. 처음 빠르기는 손과 같아 뚝 느려지지 않는다.
    act(() => vi.advanceTimersByTime(17));
    expect(at()).toBeGreaterThan(300);
    // 한 화면 400px 과 그 사이 흐른 만큼(0.6초 · 60px)이다. 그 뒤는 CSS 가 흘린다.
    act(() => vi.advanceTimersByTime(3000));
    expect(paused(rail)).toBe(false);
    expect(at()).toBeGreaterThan(690);
    expect(at()).toBeLessThanOrEqual(250 + 400 + 80);
  });

  it("마우스가 올라가 있거나 키보드 포커스가 있어 CSS 가 멈춰 두는 줄이면, 미끄러지다 그대로 멎는다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500, { heldByCss: true });
    flick(rail, 40, 80);
    act(() => vi.advanceTimersByTime(3000));
    const settled = at();
    expect(settled).toBeGreaterThan(690);
    expect(settled).toBeLessThan(705);
    act(() => vi.advanceTimersByTime(3000));
    expect(at()).toBe(settled);
    expect(paused(rail)).toBe(false);
  });

  it("미끄러지는 줄을 누르면 그 자리에 멈추고, 링크로 가지 않는다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    flick(rail, 40, 80);
    act(() => vi.advanceTimersByTime(100));
    const caught = at();
    expect(caught).toBeGreaterThan(540);
    touchAt(rail, "touchstart", 1200, 200);
    act(() => vi.advanceTimersByTime(5000));
    expect(at()).toBe(caught);
    expect(paused(rail)).toBe(true);
    touchAt(rail, "touchend", 1300, 200);
    expect(clickGoes(rail)).toBe(false);
  });

  it("거의 제 빠르기로 돌아온 줄을 톡 누르면 링크로 간다", () => {
    const { rail } = renderRail();
    layOut(rail, 500);
    flick(rail, 40, 80);
    act(() => vi.advanceTimersByTime(900));
    expect(paused(rail)).toBe(true);
    touchAt(rail, "touchstart", 5000, 200);
    touchAt(rail, "touchend", 5100, 200);
    expect(clickGoes(rail)).toBe(true);
  });

  // iOS 는 첫 touchmove 를 막지 않으면 쪽 스크롤이 손가락을 가져간다. 세로로 조금만 흔들려도 그렇다.
  it("옆으로 밀면 처음부터 쪽 스크롤을 막는다: 세로로 흔들려도 끝까지 줄이 밀린다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    touchAt(rail, "touchstart", 1000, 200, 20);
    expect(touchAt(rail, "touchmove", 1016, 180, 26)).toBe(false);
    expect(touchAt(rail, "touchmove", 1032, 160, 50)).toBe(false);
    expect(touchAt(rail, "touchmove", 1048, 150, 90)).toBe(false);
    expect(at()).toBe(550);
    // 브라우저가 이미 스크롤을 시작해 막을 수 없는 때에도 줄은 따라간다.
    touchAt(rail, "touchmove", 1064, 100, 95, { cancelable: false });
    expect(at()).toBe(600);
  });

  // WebKit 의 포인터 이벤트는 손가락이 세로로 흔들리면 취소된다: 손가락은 터치 이벤트로만 듣는다.
  it("손가락의 포인터 이벤트가 취소되거나 카드에서 나가도 밀기가 끊기지 않는다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    const card = rail.querySelector(".isg-now__name")!;
    const finger = { pointerType: "touch", button: 0, buttons: 1, pointerId: 2 };
    fireEvent.pointerDown(card, { ...finger, clientX: 200 });
    touchAt(rail, "touchstart", 1000, 200);
    fireEvent.pointerMove(card, { ...finger, clientX: 180 });
    touchAt(rail, "touchmove", 1016, 180);
    fireEvent.pointerOut(card, { ...finger, relatedTarget: null });
    fireEvent.pointerCancel(card, finger);
    touchAt(rail, "touchmove", 1032, 140);
    expect(at()).toBe(560);
    expect(rail.setPointerCapture).not.toHaveBeenCalled();
  });

  it("위아래로 밀면 쪽에 맡긴다: 줄은 밀리지 않고 서서히 다시 흐른다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    touchAt(rail, "touchstart", 1000, 200, 20);
    expect(touchAt(rail, "touchmove", 1016, 203, 40)).toBe(true);
    // 쪽을 미는 도중에 옆으로 가도 줄은 손을 따르지 않는다.
    expect(touchAt(rail, "touchmove", 1032, 120, 60)).toBe(true);
    touchAt(rail, "touchend", 1048, 120, 60);
    expect(at()).toBe(500);
    act(() => vi.advanceTimersByTime(1500));
    expect(paused(rail)).toBe(false);
    expect(at()).toBeLessThan(640);
  });

  it("손가락이 둘이면(확대) 브라우저에 맡기고, 취소되면(touchcancel) 미끄러지지 않는다", () => {
    const { rail } = renderRail();
    const at = layOut(rail, 500);
    touchAt(rail, "touchstart", 1000, 200);
    touchAt(rail, "touchstart", 1010, 200, 20, { fingers: 2 });
    expect(touchAt(rail, "touchmove", 1020, 150, 20, { fingers: 2 })).toBe(true);
    expect(at()).toBe(500);
    touchAt(rail, "touchstart", 2000, 300);
    for (let i = 1; i <= 5; i++) touchAt(rail, "touchmove", 2000 + i * 16, 300 - i * 8);
    const taken = at();
    touchAt(rail, "touchcancel", 2085, 260);
    expect(paces(at, 1)[0]).toBeLessThan(10);
    expect(at()).toBeGreaterThan(taken);
  });

  it("톡 누르면(조금 흔들려도) 링크로 가고, 밀었거나 멈추려고 누르고 있던 손을 떼면 가지 않는다", () => {
    const { rail } = renderRail();
    layOut(rail, 500);
    touchAt(rail, "touchstart", 1000, 200);
    // 막으면 iOS 가 누른 것으로 치지 않는다.
    expect(touchAt(rail, "touchmove", 1050, 197, 22)).toBe(true);
    touchAt(rail, "touchend", 1100, 197, 22);
    expect(clickGoes(rail)).toBe(true);
    touchAt(rail, "touchstart", 2000, 200);
    // 누르고 있을 때 링크 메뉴가 뜨지 않는다. 손을 뗀 뒤(마우스 오른쪽)는 그대로 뜬다.
    expect(fireEvent.contextMenu(rail)).toBe(false);
    touchAt(rail, "touchend", 3000, 200);
    expect(fireEvent.contextMenu(rail)).toBe(true);
    expect(clickGoes(rail)).toBe(false);
  });

  // iOS 는 민 뒤에 click 을 보내지 않는다. 막을 것이 남아 있으면 다음에 오는 화면 낭독기의 click 이 막힌다.
  it("민 뒤 click 이 오지 않으면, 나중에 온 click 은 막지 않는다", () => {
    const { rail } = renderRail();
    layOut(rail, 500);
    flick(rail, 40, 80);
    act(() => vi.advanceTimersByTime(1000));
    expect(clickGoes(rail)).toBe(true);
  });

  it("움직임 줄이기라 흐르지 않으면 스크롤로 민다: 마우스로 끄는 것만 옮겨 주고 손가락은 브라우저에 맡긴다", () => {
    const { rail } = renderRail();
    rail.setPointerCapture = vi.fn();
    rail.scrollLeft = 300;
    fireEvent.pointerDown(rail, { ...mouse, clientX: 200 });
    fireEvent.pointerMove(rail, { ...mouse, clientX: 100 });
    expect(rail.scrollLeft).toBe(400);
    fireEvent.pointerUp(rail, { ...mouse, buttons: 0 });
    expect(rail.scrollLeft).toBe(400);
    touchAt(rail, "touchstart", 1000, 200);
    expect(touchAt(rail, "touchmove", 1016, 100)).toBe(true);
    expect(rail.scrollLeft).toBe(400);
    expect(fireEvent.wheel(rail, { deltaX: 80, deltaY: 0 })).toBe(true);
  });

  describe("카드에 포커스가 갈 때", () => {
    /**
     * 목록이 왼쪽으로 500px 가 있어 카드 폭 200px 다섯 가운데 앞 셋이 줄(화면 0~800px) 밖이다.
     * jsdom 의 :focus-visible 은 실제 브라우저와 달라 포커스가 보이는지를 정해 준다. 실제 Tab 은 home.spec 이 본다.
     */
    function focusCard(index: number, focusVisible: boolean) {
      const { rail } = renderRail();
      const at = layOut(rail, 500);
      rail.getBoundingClientRect = () => new DOMRect(0, 0, 800, 76);
      const list = rail.children[0] as HTMLElement;
      // 화면 좌표는 움직임의 시각과 소수점 아래에서 조금 어긋난다.
      const start = -500 - 1e-9;
      list.getBoundingClientRect = () => new DOMRect(start, 0, 1000, 68);
      Array.from(list.children).forEach((li, i) => {
        li.getBoundingClientRect = () => new DOMRect(start + 200 * i, 0, 192, 68);
      });
      const card = within(list).getAllByRole("link")[index];
      card.matches = (selector) => (selector === ":focus-visible" ? focusVisible : Element.prototype.matches.call(card, selector));
      act(() => card.focus());
      return at();
    }

    it("줄 밖으로 흘러간 카드면 그 카드를 시작선으로 데려온다", () => {
      expect(focusCard(1, true)).toBe(200);
    });

    it("첫 카드는 한 바퀴의 처음으로 데려온다: 끝으로 감기면 둘째 벌만 보이고 포커스가 간 카드는 줄 밖이다", () => {
      expect(focusCard(0, true)).toBe(0);
    });

    it("보이는 카드면 그대로 둔다", () => {
      expect(focusCard(3, true)).toBe(500);
    });

    it("마우스로 누른 카드는 옮기지 않는다: 누르는 중에 카드가 달아나면 링크가 눌리지 않는다", () => {
      expect(focusCard(1, false)).toBe(500);
    });
  });
});

describe("이번 패치 티어 상위", () => {
  it("카드마다 이름 · 티어 · 승률이 있고 브롤러 상세로 간다. 그림은 이름을 되풀이하지 않고, 없으면 첫 글자다", () => {
    const { container } = render(<TopBrawlerStrip topBrawlers={TOP} />);
    const strip = screen.getByRole("region", { name: "이번 패치 티어 상위" });
    expect(within(strip).getByRole("link", { name: "브롤러 전체" })).toHaveAttribute("href", "/brawlers");
    const cards = within(within(strip).getByRole("list")).getAllByRole("link");
    expect(cards.map((a) => a.getAttribute("href"))).toEqual(["/brawlers/16000001", "/brawlers/16000016"]);
    expect(within(cards[0]).getByRole("img", { name: "티어 S" })).toHaveClass("isg-tier--sm");
    expect(cards[0]).toHaveTextContent("승률 55.8%");
    expect(cards[0].querySelector(".isg-avatar")).toHaveAttribute("data-rarity", "rare");
    expect(cards[0].querySelector(".isg-avatar__img")).toHaveAttribute("alt", "");
    expect(cards[1].querySelector("img")).toBeNull();
    expect(cards[1].querySelector(".isg-avatar__initial")).toHaveTextContent("팸");
    expect(container.querySelectorAll(".isg-pending")).toHaveLength(0);
  });
});

describe("쪽 이동", () => {
  const strips = () => (
    <>
      <RotationStrip rotation={[rot(1, "인기 급증", Date.now() + HOUR, BALL)]} renderedAt={Date.now()} />
      <TopBrawlerStrip topBrawlers={TOP} />
    </>
  );

  it("다음 쪽을 기다리는 카드에 대기 표지를 둔다", () => {
    linkStatus.pending = true;
    const { container } = render(strips());
    expect(container.querySelectorAll(":is(.isg-now__card, .isg-best__card) > .isg-pending")).toHaveLength(3);
  });

  // 상세는 첫 요청 때 만들어 카드마다 미리 받으면 쪽을 그만큼 만든다(이벤트 · 브롤러 목록과 같은 결정).
  it("카드는 상세를 미리 받지 않는다", async () => {
    const prefetch = vi.fn(() => Promise.resolve());
    vi.stubEnv("NODE_ENV", "production");
    render(
      <RouterContext.Provider value={{ prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter}>
        <Link href="/control-home">대조</Link>
        {strips()}
      </RouterContext.Provider>,
    );
    await waitFor(() => expect(prefetch).toHaveBeenCalledWith("/control-home", "/control-home", expect.anything()));
    await new Promise((r) => setTimeout(r, 200));
    const asked = prefetch.mock.calls.map((c) => (c as unknown[])[0]);
    expect(asked.filter((href) => /\/(events|brawlers)\/\d+/.test(String(href)))).toEqual([]);
  });
});
