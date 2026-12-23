import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { RotationEvent } from "@/domains/event/model";
import { hydrateAt } from "../../tests/setup/hydrateAt";
import type { TopBrawler } from "../_lib/homeStrips";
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
    return { container, rail: container.querySelector<HTMLElement>(".isg-nowrail") };
  };
  const paused = (rail: HTMLElement | null) => rail?.dataset.paused === "true";

  /** jsdom 은 배치도 CSS 움직임도 없다: 한 바퀴(폭 1000px · 10초)와 시각을 가진 움직임을 두 벌에 넣는다. */
  function withMotion(rail: HTMLElement, currentTime: number) {
    const motions = Array.from(rail.children, (list) => {
      const motion = { currentTime, effect: { getComputedTiming: () => ({ duration: 10_000, delay: 2000 }) } };
      Object.assign(list, { getAnimations: () => [motion] });
      list.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 68);
      return motion;
    });
    return () => motions.map((m) => m.currentTime);
  }
  const push = (rail: HTMLElement, left: number) => {
    rail.scrollLeft = left;
    fireEvent.scroll(rail);
  };

  afterEach(() => vi.useRealTimers());

  it("넷까지는 흐르지 않는다: 카드 한 벌이고 멈춤 단추가 없다", () => {
    const { container, rail } = renderRail(4);
    expect(rail).toBeNull();
    expect(container.querySelectorAll(".isg-now")).toHaveLength(1);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("다섯부터는 같은 카드를 두 벌 잇되, 화면 낭독기와 키보드에는 한 벌만 있다", () => {
    const { rail } = renderRail(5);
    const [first, copy] = Array.from(rail!.children) as HTMLElement[];
    expect(rail!.children).toHaveLength(2);
    expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(5);
    expect(copy).toHaveAttribute("aria-hidden", "true");
    const links = (ul: HTMLElement) => Array.from(ul.querySelectorAll("a"));
    expect(links(copy).map((a) => a.getAttribute("href"))).toEqual(links(first).map((a) => a.getAttribute("href")));
    for (const a of links(copy)) expect(a).toHaveAttribute("tabindex", "-1");
    // 한 바퀴의 시간이 이벤트 수를 따른다(CSS).
    for (const ul of [first, copy]) expect(ul.style.getPropertyValue("--n")).toBe("5");
  });

  it("멈춤 단추로 멈추면 다시 누를 때까지 흐르지 않는다", () => {
    vi.useFakeTimers();
    const { rail } = renderRail();
    const button = screen.getByRole("button", { name: "움직임 멈추기" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(paused(rail)).toBe(false);
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    // 멈춘 동안 밀고 손을 떼도 멈춘 채다.
    push(rail!, 300);
    act(() => vi.advanceTimersByTime(10_000));
    expect(paused(rail)).toBe(true);
    fireEvent.click(button);
    expect(paused(rail)).toBe(false);
  });

  it("손을 대거나 미는 동안은 멈추고, 손을 떼고 3초 뒤 민 자리에서 다시 흐른다", () => {
    vi.useFakeTimers();
    const { rail } = renderRail();
    const times = withMotion(rail!, 2000 + 9000);
    fireEvent.touchStart(rail!, { touches: [{ identifier: 1, target: rail! }] });
    expect(paused(rail)).toBe(true);
    push(rail!, 300);
    // 손을 대고 있으면 아무리 지나도 멈춘 채다.
    act(() => vi.advanceTimersByTime(10_000));
    expect(paused(rail)).toBe(true);
    expect(rail!.scrollLeft).toBe(300);
    fireEvent.touchEnd(rail!, { touches: [] });
    act(() => vi.advanceTimersByTime(2900));
    expect(paused(rail)).toBe(true);
    act(() => vi.advanceTimersByTime(100));
    expect(paused(rail)).toBe(false);
    // 300px 은 3초어치다. 9초 + 3초는 한 바퀴(10초)를 넘어 2초 자리다.
    expect(times()).toEqual([4000, 4000]);
    expect(rail!.scrollLeft).toBe(0);
    // 0 으로 돌린 스크롤 알림으로는 다시 멈추지 않는다.
    fireEvent.scroll(rail!);
    expect(paused(rail)).toBe(false);
  });

  describe("카드에 포커스가 갈 때", () => {
    /**
     * 카드 폭 200px 다섯. 줄은 화면 0~800px 이고 목록은 왼쪽으로 500px 가 있다(한 바퀴의 5초 자리): 앞 셋이 줄 밖이다.
     * jsdom 의 :focus-visible 은 실제 브라우저와 달라 포커스가 보이는지를 정해 준다. 실제 Tab 은 home.spec 이 본다.
     */
    function focusCard(index: number, focusVisible: boolean) {
      const { rail } = renderRail();
      const times = withMotion(rail!, 2000 + 5000);
      rail!.getBoundingClientRect = () => new DOMRect(0, 0, 800, 76);
      const list = rail!.children[0] as HTMLElement;
      list.getBoundingClientRect = () => new DOMRect(-500, 0, 1000, 68);
      Array.from(list.children).forEach((li, i) => {
        li.getBoundingClientRect = () => new DOMRect(200 * i - 500, 0, 192, 68);
      });
      const card = within(list).getAllByRole("link")[index];
      card.matches = (selector) => (selector === ":focus-visible" ? focusVisible : Element.prototype.matches.call(card, selector));
      act(() => card.focus());
      return times();
    }

    it("줄 밖으로 흘러간 카드면 그 카드를 시작선으로 데려온다", () => {
      // 둘째 카드는 목록 처음에서 200px: 한 바퀴(1000px · 10초)의 2초 자리다.
      expect(focusCard(1, true)).toEqual([4000, 4000]);
    });

    it("보이는 카드면 그대로 둔다", () => {
      expect(focusCard(3, true)).toEqual([7000, 7000]);
    });

    it("마우스로 누른 카드는 옮기지 않는다: 누르는 중에 카드가 달아나면 링크가 눌리지 않는다", () => {
      expect(focusCard(1, false)).toEqual([7000, 7000]);
    });
  });

  it("움직임 줄이기라 흐르지 않으면 민 자리를 그대로 둔다", () => {
    vi.useFakeTimers();
    const { rail } = renderRail();
    push(rail!, 300);
    act(() => vi.advanceTimersByTime(3000));
    expect(rail!.scrollLeft).toBe(300);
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
