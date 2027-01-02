import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { RouterProvider, fakeRouter } from "../../../tests/setup/nextRouter";
import type { RecentEntry } from "@/lib/recentEntry";
import { RECENTS_KEY } from "@/web/recentSearchStorage";
import { useRecentSearches } from "./recents";

// 합성 값만 쓴다.
const seed = (entries: Omit<RecentEntry, "addedAt">[]) =>
  localStorage.setItem(RECENTS_KEY, JSON.stringify(entries.map((e, i) => ({ ...e, addedAt: 1000 - i }))));

const PLAYER = { type: "player", key: "#2PQ9L8YV", name: "옛이름", imageUrl: null, sub: "#2PQ9L8YV" } as const;
const CLUB = { type: "club", key: "#9PJ0VGR2", name: "옛클럽", imageUrl: null, sub: "#9PJ0VGR2" } as const;
const BRAWLER = { type: "brawler", key: "16000001", name: "옛콜트", imageUrl: null, sub: "대미지 딜러" } as const;
const EVENT = { type: "event", key: "15000007", name: "옛맵", imageUrl: null, sub: "젬 그랩" } as const;

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  return createElement(QueryClientProvider, { client }, children);
}

/** 주소(usePathname)를 바꿀 수 있는 wrapper. QueryClient 는 한 번만 만든다. */
function routedWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  const router = fakeRouter();
  const state = { pathname: "/brawlers" };
  const Wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(RouterProvider, { router, pathname: state.pathname }, children),
    );
  return { Wrapper, state };
}

type Status = number | "ok";
function api(s: { player?: Status; club?: Status; event?: Status; brawlers?: Status }) {
  const calls = { player: 0, club: 0, event: 0, brawlers: 0 };
  const fail = (v: Status | undefined) => (typeof v === "number" ? new HttpResponse(null, { status: v }) : null);
  server.use(
    http.get("*/v1/players/:tag", () => {
      calls.player += 1;
      return (
        fail(s.player) ??
        HttpResponse.json({
          tag: "#2PQ9L8YV",
          name: "새이름",
          nameColor: null,
          iconId: 28000000,
          iconImageUrl: "https://cdn.imstargg.test/icon.webp",
          trophies: 1000,
          highestTrophies: 1000,
          expLevel: 1,
          expPoints: 1,
          qualifiedFromChampionshipChallenge: false,
          victories3vs3: 0,
          victoriesSolo: 0,
          victoriesDuo: 0,
          bestRoboRumbleTime: 0,
          bestTimeAsBigBrawler: 0,
          totalPrestigeLevel: 0,
          club: null,
        })
      );
    }),
    http.get("*/v1/clubs/:tag", () => {
      calls.club += 1;
      return (
        fail(s.club) ??
        HttpResponse.json({
          tag: "#9PJ0VGR2",
          name: "새클럽",
          description: "",
          type: "OPEN",
          badgeId: 1,
          badgeImageUrl: null,
          requiredTrophies: 0,
          trophies: 0,
          members: [],
        })
      );
    }),
    http.get("*/v1/events/:id", () => {
      calls.event += 1;
      return (
        fail(s.event) ??
        HttpResponse.json({
          id: 15000007,
          mode: { id: 0, name: { ko: "젬 그랩" }, iconImageUrl: "https://cdn.imstargg.test/gem.webp", resultType: "RESULT" },
          mapName: { ko: "새맵" },
          brawlStarsMapName: null,
          mapImageUrl: null,
        })
      );
    }),
    http.get("*/v1/brawlers", () => {
      calls.brawlers += 1;
      return (
        fail(s.brawlers) ??
        HttpResponse.json({
          content: [
            { id: 16000001, name: { ko: "콜트" }, rarity: "RARE", role: "MARKSMAN", portraitImageUrl: "https://cdn.imstargg.test/colt.webp", pinImageUrl: null },
          ],
        })
      );
    }),
  );
  return calls;
}

const names = (entries: RecentEntry[]) => entries.map((e) => e.name);

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe("useRecentSearches", () => {
  it("저장한 값으로 먼저 그리고, 닫혀 있으면 부르지 않는다", () => {
    seed([PLAYER, BRAWLER]);
    const calls = api({});
    const { result } = renderHook(() => useRecentSearches(false), { wrapper });
    expect(names(result.current.entries)).toEqual(["옛이름", "옛콜트"]);
    expect(calls).toEqual({ player: 0, club: 0, event: 0, brawlers: 0 });
  });

  it("열 때 한 번만 재검증: 브롤러는 목록 한 번, 나머지는 항목마다. 두 번 열어도 요청 수 그대로", async () => {
    seed([PLAYER, CLUB, BRAWLER, EVENT]);
    // 실패는 캐시되지 않아 막지 않으면 다시 연 때 또 부른다
    const calls = api({ event: 500 });
    const { result, rerender } = renderHook(({ open }) => useRecentSearches(open), {
      wrapper,
      initialProps: { open: false },
    });

    rerender({ open: true });
    await waitFor(() => expect(names(result.current.entries)).toEqual(["새이름", "새클럽", "콜트", "옛맵"]));
    expect(calls).toEqual({ player: 1, club: 1, event: 1, brawlers: 1 });
    const player = result.current.entries[0];
    expect(player).toMatchObject({ imageUrl: "https://cdn.imstargg.test/icon.webp", sub: "#2PQ9L8YV" });
    expect(result.current.entries[2]).toMatchObject({ sub: "저격수", imageUrl: "https://cdn.imstargg.test/colt.webp" });
    // 저장소에도 덮어쓴다
    expect(JSON.parse(localStorage.getItem(RECENTS_KEY)!)[0].name).toBe("새이름");

    rerender({ open: false });
    rerender({ open: true });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls).toEqual({ player: 1, club: 1, event: 1, brawlers: 1 });
  });

  it("한 주소에서는 한 번만, 주소가 바뀌면(헤더가 레이아웃에 남아 있어도) 다음에 열 때 한 번 더 재검증", async () => {
    seed([PLAYER]);
    // 실패는 캐시되지 않아 요청 수가 재검증 횟수다
    const calls = api({ player: 500 });
    const { Wrapper, state } = routedWrapper();
    const { rerender } = renderHook(({ open }) => useRecentSearches(open), {
      wrapper: Wrapper,
      initialProps: { open: false },
    });
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

    rerender({ open: true });
    await waitFor(() => expect(calls.player).toBe(1));

    // 같은 주소에서 닫았다 다시 열기: 부르지 않는다
    rerender({ open: false });
    rerender({ open: true });
    await settle();
    expect(calls.player).toBe(1);

    // 다른 주소로(클라이언트 이동): 닫힌 동안은 부르지 않고, 열 때 한 번
    rerender({ open: false });
    state.pathname = "/events";
    rerender({ open: false });
    await settle();
    expect(calls.player).toBe(1);
    rerender({ open: true });
    await waitFor(() => expect(calls.player).toBe(2));
    rerender({ open: false });
    rerender({ open: true });
    await settle();
    expect(calls.player).toBe(2);
  });

  it("404 항목은 지우고, 500 항목은 저장한 값 그대로 둔다", async () => {
    seed([PLAYER, CLUB, EVENT]);
    const calls = api({ player: 404, club: 500, event: 404 });
    const { result } = renderHook(() => useRecentSearches(true), { wrapper });

    await waitFor(() => expect(names(result.current.entries)).toEqual(["옛클럽"]));
    expect(calls).toMatchObject({ player: 1, club: 1, event: 1 });
    expect(JSON.parse(localStorage.getItem(RECENTS_KEY)!)).toHaveLength(1);
  });

  it("브롤러 목록에 없는 브롤러는 지운다(목록이 모든 브롤러)", async () => {
    seed([{ ...BRAWLER, key: "16009999" }, BRAWLER]);
    api({});
    const { result } = renderHook(() => useRecentSearches(true), { wrapper });
    await waitFor(() => expect(result.current.entries.map((e) => e.key)).toEqual(["16000001"]));
  });

  it("add · remove · clear 는 목록을 바로 바꾼다(최신이 앞, 종류+키 중복 제거)", () => {
    seed([PLAYER]);
    const { result } = renderHook(() => useRecentSearches(), { wrapper });

    act(() => result.current.add(BRAWLER));
    expect(names(result.current.entries)).toEqual(["옛콜트", "옛이름"]);
    act(() => result.current.add(PLAYER));
    expect(names(result.current.entries)).toEqual(["옛이름", "옛콜트"]);

    act(() => result.current.deleteEntry("player", "#2PQ9L8YV"));
    expect(names(result.current.entries)).toEqual(["옛콜트"]);

    act(() => result.current.clear());
    expect(result.current.entries).toEqual([]);
    expect(localStorage.getItem(RECENTS_KEY)).toBeNull();
  });

  it("다른 훅 인스턴스의 변경도 받는다", () => {
    const a = renderHook(() => useRecentSearches(), { wrapper });
    const b = renderHook(() => useRecentSearches(), { wrapper });
    act(() => a.result.current.add(PLAYER));
    expect(names(b.result.current.entries)).toEqual(["옛이름"]);
  });
});
