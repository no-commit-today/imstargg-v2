import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import { server } from "../../../../shared/tests/setup/msw";
import { RouterProvider, fakeRouter } from "../../../tests/setup/nextRouter";
import type { EventsPageData } from "../_lib/loadEventsPage";
import { EventsScreen } from "./EventsScreen";
import type { EventModeKey } from "@/domains/event/modeKey";

const MIN = 60_000;
const HOUR = 60 * MIN;

const COLOR: Partial<Record<number, EventModeKey>> = { 0: "gem-grab", 2: "heist", 5: "brawl-ball", 17: "hot-zone" };
const ev = (id: number, map: string, modeId: number, modeName: string): BattleEvent => ({
  id,
  mode: { id: modeId, name: modeName, iconImageUrl: `https://cdn.test/mode/${modeId}.webp`, resultType: "RESULT", colorKey: COLOR[modeId] ?? null },
  mapName: map,
  mapImageUrl: `https://cdn.test/map/${id}.webp`,
});
const rot = (event: BattleEvent, endMs: number): RotationEvent => ({
  event,
  startTime: new Date(endMs - 24 * HOUR).toISOString(),
  endTime: new Date(endMs).toISOString(),
});

const BALL = ev(15001330, "인기 급증", 5, "브롤볼");
const GEM = ev(15000007, "암석 광산", 0, "젬그랩");
const BASKET = ev(15000387, "역전", 22, "바스켓 브롤");
const HEIST = ev(15000053, "뜨거운 감자", 2, "하이스트");
const HOTZONE = ev(15000293, "평행선", 17, "핫존");

/** 그린 뒤 브라우저 시각으로 바뀌는 사이(몇 ms)에 큰 단위가 내려가지 않게 둔 여유. */
const SLACK = 30_000;

function pageData(now: number, over: Partial<EventsPageData> = {}): EventsPageData {
  return {
    rotation: [
      rot(BALL, now + 8 * HOUR + 48 * MIN + SLACK),
      rot(GEM, now + 48 * MIN + SLACK),
      rot(BASKET, now + 4 * HOUR + 30 * MIN + SLACK),
    ],
    ranked: [HEIST, HOTZONE],
    renderedAt: now,
    ...over,
  };
}

/** 같은 공급자(QueryClient · 가짜 라우터)로 다시 그릴 수 있게 wrapper 로 그린다. */
function renderScreen(data: EventsPageData) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  const router = fakeRouter();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} pathname="/events">
        {children}
      </RouterProvider>
    </QueryClientProvider>
  );
  const view = render(<EventsScreen {...data} />, { wrapper });
  return { ...view, router, queryClient };
}

type SearchReply = { body?: BattleEvent[] | unknown[]; status?: number; wait?: number };

/** 목록 · 맵 이름 검색 요청을 센다. 검색은 이름마다 응답을 고른다. */
function useApi(search: Record<string, SearchReply> = {}) {
  const calls = { rotation: 0, ranked: 0, search: [] as string[] };
  server.use(
    http.get("*/v1/events/rotation", () => {
      calls.rotation += 1;
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/events/ranked", () => {
      calls.ranked += 1;
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/event/search", async ({ request }) => {
      const name = new URL(request.url).searchParams.get("name") ?? "";
      calls.search.push(name);
      const reply = search[name] ?? { body: [] };
      if (reply.wait) await delay(reply.wait);
      return reply.status ? new HttpResponse(null, { status: reply.status }) : HttpResponse.json({ content: reply.body });
    }),
  );
  return calls;
}

const dto = (e: BattleEvent) => ({
  id: e.id,
  mode: e.mode ? { ...e.mode, name: { ko: e.mode.name } } : null,
  mapName: { ko: e.mapName },
  brawlStarsMapName: null,
  mapImageUrl: e.mapImageUrl,
});

const section = (name: string) => screen.getByRole("region", { name });
const cardsIn = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLAnchorElement>("a.isg-event"));

beforeEach(() => {
  window.history.replaceState(null, "", "/events");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("EventsScreen", () => {
  it("첫 렌더: 현재 진행 중(곧 끝나는 순서 · 남은 시간 칩) · 경쟁전 맵(칩 없음), 다시 받지 않는다", async () => {
    const calls = useApi();
    renderScreen(pageData(Date.now()));

    const rotation = section("현재 진행 중");
    const cards = cardsIn(rotation);
    expect(cards.map((a) => a.querySelector(".isg-mode__sub")?.textContent)).toEqual(["암석 광산", "역전", "인기 급증"]);
    expect(cards.map((a) => a.querySelector(".isg-event__left")?.textContent)).toEqual(["48분 남음", "4시간 남음", "8시간 남음"]);
    expect(cards[0]).toHaveAttribute("href", "/events/15000007");
    expect(cards[0]).toHaveAttribute("data-mode", "gem-grab");
    // 색을 정하지 않은 모드(바스켓 브롤)는 data-mode 없이 회색 띠
    expect(cards[1]).not.toHaveAttribute("data-mode");
    expect(within(rotation).getByText("곧 끝나는 맵부터 보여요")).toBeInTheDocument();

    const ranked = section("경쟁전 맵");
    expect(cardsIn(ranked).map((a) => a.querySelector(".isg-mode__sub")?.textContent)).toEqual(["뜨거운 감자", "평행선"]);
    expect(ranked.querySelector(".isg-event__left")).toBeNull();
    expect(within(ranked).getByText("이번 시즌 경쟁전에 나오는 맵이에요")).toBeInTheDocument();
    // 묶음의 개수를 쓰지 않는다.
    expect(screen.queryByText(/^\d+개$/)).toBeNull();

    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toEqual({ rotation: 0, ranked: 0, search: [] });
  });

  it("끝난 이벤트는 칩 없이 맨 뒤에 남는다", () => {
    useApi();
    const now = Date.now();
    renderScreen(pageData(now, { rotation: [rot(GEM, now - MIN), rot(BALL, now + 2 * HOUR + SLACK)] }));
    const cards = cardsIn(section("현재 진행 중"));
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector(".isg-event__left")).toHaveTextContent("2시간 남음");
    expect(cards[1].querySelector(".isg-event__left")).toBeNull();
    expect(screen.queryByText(/종료/)).toBeNull();
  });

  it("가장 이른 종료 시각 뒤 router.refresh 를 한 번 부른다: 같은 데이터로 다시 그려도 다시 부르지 않고, 새 종료 시각이면 한 번 더", () => {
    vi.useFakeTimers();
    useApi();
    const now = Date.now();
    const data = pageData(now, { rotation: [rot(GEM, now + MIN), rot(BALL, now + 3 * HOUR)] });
    const { router, rerender } = renderScreen(data);

    act(() => vi.advanceTimersByTime(MIN - 1));
    expect(router.refresh).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);

    // 새로 받은 값이 같으면(CDN 에 남은 목록) 다시 부르지 않는다.
    rerender(<EventsScreen {...data} rotation={[...data.rotation]} />);
    act(() => vi.advanceTimersByTime(10 * MIN));
    expect(router.refresh).toHaveBeenCalledTimes(1);

    // 끝난 이벤트가 빠진 새 로테이션: 다음 종료 시각 뒤 한 번 더.
    rerender(<EventsScreen {...data} rotation={[rot(BALL, now + 3 * HOUR)]} />);
    act(() => vi.advanceTimersByTime(3 * HOUR));
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("다시 받은 값이 계속 옛 목록(끝난 이벤트가 남음)이어도 다음 종료 시각 뒤 한 번 더 받는다", () => {
    vi.useFakeTimers();
    useApi();
    const now = Date.now();
    const data = pageData(now, { rotation: [rot(GEM, now + MIN), rot(BALL, now + 3 * HOUR)] });
    const { router, rerender } = renderScreen(data);

    act(() => vi.advanceTimersByTime(MIN + 3_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    rerender(<EventsScreen {...data} rotation={[...data.rotation]} />);
    act(() => vi.advanceTimersByTime(3 * HOUR));
    expect(router.refresh).toHaveBeenCalledTimes(2);
    // 남은 종료 시각이 없으면 더 부르지 않는다.
    act(() => vi.advanceTimersByTime(24 * HOUR));
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("모두 끝난 옛 목록이면 한 번만 다시 받고 멈춘다(고리 없음)", () => {
    vi.useFakeTimers();
    useApi();
    const now = Date.now();
    const data = pageData(now, { rotation: [rot(GEM, now - 2 * HOUR), rot(BALL, now - HOUR), rot(BASKET, now - MIN)] });
    const { router, rerender } = renderScreen(data);

    act(() => vi.advanceTimersByTime(3_000));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    rerender(<EventsScreen {...data} rotation={[...data.rotation]} />);
    act(() => vi.advanceTimersByTime(HOUR));
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("경쟁전 맵이 없으면 그 묶음을 그리지 않는다", () => {
    useApi();
    renderScreen(pageData(Date.now(), { ranked: [] }));
    expect(screen.queryByRole("region", { name: "경쟁전 맵" })).toBeNull();
  });

  it("진행 중인 이벤트가 없으면 묶음 안에 빈 상태", () => {
    useApi();
    renderScreen(pageData(Date.now(), { rotation: [] }));
    const rotation = section("현재 진행 중");
    expect(within(rotation).getByText("진행 중인 이벤트가 없어요")).toBeInTheDocument();
    expect(cardsIn(rotation)).toHaveLength(0);
  });

  describe("데스크탑 맵 이름 검색", () => {
    it("입력이 멈춘 뒤 event/search 를 한 번 부르고 목록 대신 결과를 보인다(744 미만은 CSS 로 목록)", async () => {
      const calls = useApi({ 감자: { body: [dto(HEIST)] } });
      const user = userEvent.setup();
      renderScreen(pageData(Date.now()));

      const field = screen.getByRole("searchbox", { name: "맵 이름 검색" });
      expect(field.closest(".isg-search")).toHaveClass("max-md:hidden");
      await user.type(field, "감자");

      const results = await screen.findByRole("region", { name: "검색 결과" });
      await waitFor(() => expect(cardsIn(results).map((a) => a.querySelector(".isg-mode__sub")?.textContent)).toEqual(["뜨거운 감자"]));
      expect(within(results).queryByText(/\d+개/)).toBeNull();
      // 744 미만에는 맵 이름 칸이 없다: 찾던 채로 폭이 줄면 결과가 아니라 거르지 않은 목록이 보인다.
      expect(results).toHaveClass("max-md:hidden");
      expect(cardsIn(section("현재 진행 중"))).toHaveLength(3);
      expect(field).toHaveFocus();
      expect(section("현재 진행 중").parentElement).toHaveClass("md:hidden");
      expect(calls.search).toEqual(["감자"]);
    });

    it("새 검색어를 받는 동안 앞 검색어의 결과를 보이지 않는다", async () => {
      useApi({ 감자: { body: [dto(HEIST)] }, 감자x: { body: [], wait: 400 } });
      const user = userEvent.setup();
      renderScreen(pageData(Date.now()));
      const field = screen.getByRole("searchbox", { name: "맵 이름 검색" });
      await user.type(field, "감자");
      const results = await screen.findByRole("region", { name: "검색 결과" });
      await waitFor(() => expect(cardsIn(results)).toHaveLength(1));

      await user.type(field, "x");
      await waitFor(() => expect(results.querySelector('[aria-busy="true"]')).not.toBeNull());
      expect(cardsIn(results)).toHaveLength(0);
      expect(await within(results).findByText("‘감자x’ 검색 결과가 없어요")).toBeInTheDocument();
    });

    it("결과가 없으면 문구 + '검색어 지우기': 누르면 목록으로 돌아가고 포커스는 이름 칸", async () => {
      useApi({ 없는맵: { body: [] } });
      const user = userEvent.setup();
      renderScreen(pageData(Date.now()));
      const field = screen.getByRole("searchbox", { name: "맵 이름 검색" });
      await user.type(field, "없는맵");
      expect(await screen.findByText("‘없는맵’ 검색 결과가 없어요")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "검색어 지우기" }));
      expect(field).toHaveValue("");
      expect(field).toHaveFocus();
      expect(screen.queryByRole("region", { name: "검색 결과" })).toBeNull();
      expect(section("현재 진행 중").parentElement).not.toHaveClass("md:hidden");
    });

    it("검색이 실패하면 다시 시도", async () => {
      let fail = true;
      let hits = 0;
      server.use(
        http.get("*/v1/event/search", async () => {
          hits += 1;
          if (fail) return new HttpResponse(null, { status: 500 });
          await delay(100);
          return HttpResponse.json({ content: [dto(HEIST)] });
        }),
      );
      const user = userEvent.setup();
      renderScreen(pageData(Date.now()));
      await user.type(screen.getByRole("searchbox", { name: "맵 이름 검색" }), "감자");
      expect(await screen.findByText("이벤트를 불러오지 못했어요")).toBeInTheDocument();
      fail = false;
      const failedHits = hits;
      const retry = screen.getByRole("button", { name: "다시 시도" });
      await user.click(retry);
      await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
      await user.click(retry);
      const results = screen.getByRole("region", { name: "검색 결과" });
      await waitFor(() => expect(cardsIn(results)).toHaveLength(1));
      expect(hits).toBe(failedHits + 1);
      // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 절의 제목으로 간다
      expect(within(results).getByRole("heading", { name: "검색 결과" })).toHaveFocus();
    });

    it("실패 → 성공 뒤의 다시 받기(창 포커스 · stale) 동안에는 결과가 남고 오류 카드가 번쩍이지 않는다", async () => {
      let fail = true;
      server.use(
        http.get("*/v1/event/search", async () => {
          if (fail) return new HttpResponse(null, { status: 500 });
          await delay(150);
          return HttpResponse.json({ content: [dto(HEIST)] });
        }),
      );
      const user = userEvent.setup();
      const { queryClient } = renderScreen(pageData(Date.now()));
      await user.type(screen.getByRole("searchbox", { name: "맵 이름 검색" }), "감자");
      expect(await screen.findByText("이벤트를 불러오지 못했어요")).toBeInTheDocument();
      fail = false;
      await user.click(screen.getByRole("button", { name: "다시 시도" }));
      const results = screen.getByRole("region", { name: "검색 결과" });
      await waitFor(() => expect(cardsIn(results)).toHaveLength(1));

      const refetching = queryClient.refetchQueries({ type: "active" });
      await waitFor(() => expect(queryClient.isFetching()).toBe(1));
      expect(screen.queryByText("이벤트를 불러오지 못했어요")).toBeNull();
      expect(cardsIn(screen.getByRole("region", { name: "검색 결과" }))).toHaveLength(1);
      await refetching;
    });
  });
});
