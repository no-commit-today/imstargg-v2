import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { Activity, type ReactNode } from "react";
import type { SearchView } from "@/features/search/runSearch";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { COLT, searchReplies } from "../../../tests/setup/replies";
import { useSearchPreview } from "./useSearchPreview";

const FOUR = (q: string) => Object.keys(searchReplies(q)).slice(0, 4).map((path) => `GET ${path}`);
const [PLAYERS, CLUBS] = Object.keys(searchReplies("a"));
const failing = () => new Response(null, { status: 503 });

let client: QueryClient;
/** 화면이 보이는가. 바꾼 뒤 다시 그린다. */
let shown: boolean;
/** 한 번이라도 그려진 결과. */
let drawn: SearchView[];
beforeEach(() => {
  jest.useFakeTimers();
  client = createQueryClient();
  shown = true;
  drawn = [];
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>
    <Activity mode={shown ? "visible" : "hidden"}>{children}</Activity>
  </QueryClientProvider>
);
const search = (query: string) =>
  renderHook(
    (text: string) => {
      const view = useSearchPreview(text);
      if (view) drawn.push(view);
      return view;
    },
    { wrapper, initialProps: query },
  );
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const names = (group: SearchView["players"] | SearchView["clubs"]) => (group.status === "ok" ? group.items.map(({ name }) => name) : group.status);

test("200ms 안에 이어 치면 마지막 글만 묻는다", async () => {
  const api = mockApi(searchReplies("콜트", { players: [COLT.player] }));
  const { result, rerender } = await search("ㅋ");
  for (const text of ["코", "콜", "콜트"]) {
    await pass(199);
    await rerender(text);
  }
  await pass(199);
  expect(requestsOf(api)).toEqual([]);
  expect(result.current).toBeUndefined();
  await pass(1);
  expect(requestsOf(api)).toEqual(FOUR("콜트"));
  expect(names(result.current!.players)).toEqual(["콜트장인"]);
  // 다음 글 아래에 앞 글의 결과를 비추지 않는다
  await rerender("콜트장");
  expect(result.current).toBeUndefined();
  // 받아 둔 글로 돌아와도 60초 안에는 다시 묻지 않는다
  await rerender("콜트");
  await pass(300);
  expect(requestsOf(api)).toHaveLength(4);
});

test("`a` 의 늦은 답은 `ab` 아래에 보이지 않는다", async () => {
  const doors: Record<string, () => void> = {};
  /** 문을 열어야 오는 플레이어의 답. */
  const late = (q: string) => {
    const body = { content: [{ ...COLT.player, name: q }], hasNext: false };
    return () => new Promise<Response>((resolve) => (doors[q] = () => resolve(Response.json(body))));
  };
  const replies = (q: string) => ({ ...searchReplies(q), [Object.keys(searchReplies(q))[0]!]: late(q) });
  mockApi({ ...replies("a"), ...replies("ab") });
  const { result, rerender } = await search("a");
  await pass(200);
  await rerender("ab");
  // 200ms 를 기다리는 동안에 온다
  await act(async () => doors.a!());
  await pass(200);
  expect(drawn).toEqual([]);
  await act(async () => doors.ab!());
  expect(names(result.current!.players)).toEqual(["ab"]);
  expect(new Set(drawn.map(({ query }) => query))).toEqual(new Set(["ab"]));
});

test("클럽만 503 이면 클럽만 실패다", async () => {
  mockApi({ ...searchReplies("a", { players: [COLT.player] }), [CLUBS!]: failing });
  const { result } = await search("a");
  await pass(1_500);
  expect(names(result.current!.clubs)).toBe("error");
  expect(names(result.current!.players)).toEqual(["콜트장인"]);
  expect([result.current!.brawlers.status, result.current!.events.status]).toEqual(["ok", "ok"]);
});

test("다시 받지 못한 묶음은 받아 둔 것이 남는다", async () => {
  const replies: Parameters<typeof mockApi>[0] = searchReplies("a", { players: [COLT.player], clubs: [COLT.club] });
  mockApi(replies);
  const { result, rerender } = await search("a");
  await pass(300);
  for (const path of [PLAYERS!, CLUBS!]) replies[path] = failing;
  await rerender("");
  await pass(61_000);
  await rerender("a");
  await pass(1_500);
  expect([names(result.current!.players), names(result.current!.clubs)]).toEqual([["콜트장인"], ["콜트 연구회"]]);
});

test("브롤러가 없으면 통계를 묻지 않는다", async () => {
  const api = mockApi({ ...searchReplies("콜레트"), ...searchReplies("콜트", { brawlers: [COLT.brawler] }) });
  const { result, rerender } = await search("콜레트");
  await pass(300);
  expect(requestsOf(api)).toEqual(FOUR("콜레트"));
  await rerender("콜트");
  await pass(300);
  expect(requestsOf(api).slice(8)).toEqual(["GET /v1/statistics/patches", "GET /v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11"]);
  expect(result.current!.brawlers).toMatchObject({ items: [{ tier: "B" }] });
});

test("패치가 없으면 통계를 묻지 않고 티어를 비운다", async () => {
  const api = mockApi({ ...searchReplies("콜트", { brawlers: [COLT.brawler] }), "/v1/statistics/patches": { content: [] } });
  const { result } = await search("콜트");
  await pass(300);
  expect(requestsOf(api).slice(4)).toEqual(["GET /v1/statistics/patches"]);
  expect(result.current!.brawlers).toMatchObject({ status: "ok", items: [{ tier: null, winRate: null }] });
});

test("`#` 없는 태그가 넷 다 0건이면 태그로 다시 찾는다", async () => {
  const api = mockApi({ ...searchReplies("2pq9l8yv"), ...searchReplies("#2PQ9L8YV", { clubs: [COLT.club] }) });
  const { result } = await search("2pq9l8yv");
  await pass(300);
  expect(requestsOf(api)).toEqual([...FOUR("2pq9l8yv"), ...FOUR("#2PQ9L8YV").slice(0, 2)]);
  expect(result.current).toMatchObject({ mode: "bareTag", tag: "#2PQ9L8YV", loadable: { player: true, club: false } });
  expect(names(result.current!.clubs)).toEqual(["콜트 연구회"]);
});

test("빈 글은 묻지 않고, 가려지면 타이머와 늦은 답을 버린다", async () => {
  let open!: () => void;
  const api = mockApi({ ...searchReplies("a"), [PLAYERS!]: () => new Promise<Response>((resolve) => (open = () => resolve(Response.json({ content: [], hasNext: false })))) });
  const { result, rerender } = await search("");
  await pass(1_000);
  await rerender("a");
  await pass(199);
  shown = false;
  await rerender("a");
  await pass(1_000);
  expect(requestsOf(api)).toEqual([]);

  shown = true;
  await rerender("a");
  await pass(200);
  expect(requestsOf(api)).toHaveLength(4);
  shown = false;
  await rerender("a");
  await act(async () => open());
  await pass(1_000);
  expect(drawn).toEqual([]);
  expect(result.current).toBeUndefined();
});
