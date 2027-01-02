import { onlineManager, QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { Activity, type ReactNode } from "react";
import type { SearchView } from "@/features/search/runSearch";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { COLT, searchReplies } from "../../../tests/setup/replies";
import { useSearchResult } from "./useSearchResult";

const FOUND = { players: [COLT.player], clubs: [COLT.club], brawlers: [COLT.brawler], events: [COLT.event] };
const REPLIES = searchReplies("콜트", FOUND, 20);
const [PLAYERS, CLUBS] = Object.keys(REPLIES);
/** 넷과 브롤러의 통계. */
const ALL = Object.keys(REPLIES).map((path) => `GET ${path}`);
type Replies = Parameters<typeof mockApi>[0];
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
const search = (q: string) =>
  renderHook(
    (text: string) => {
      const result = useSearchResult(text);
      if (result.view) drawn.push(result.view);
      return result;
    },
    { wrapper, initialProps: q },
  );
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const statuses = ({ brawlers, events, players, clubs }: SearchView) => [brawlers.status, events.status, players.status, clubs.status];
/** 클럽만 받지 못한 결과에서 시작한다. replies 를 고치면 다음 답이 바뀐다. */
async function clubsFailed() {
  const replies: Replies = { ...REPLIES, [CLUBS!]: failing };
  const api = mockApi(replies);
  const { result } = await search("콜트");
  await pass(1_500);
  expect(statuses(result.current.view!)).toEqual(["ok", "ok", "ok", "error"]);
  return { api, replies, result };
}

test("플레이어와 클럽은 20건씩 묻고, 빈 글은 묻지 않는다", async () => {
  const api = mockApi(REPLIES);
  const { result, rerender } = await search("");
  await pass(1_000);
  expect(requestsOf(api)).toEqual([]);
  expect(result.current.view).toBeUndefined();
  await rerender("콜트");
  await pass(100);
  expect(requestsOf(api)).toEqual(ALL);
  expect(result.current.view).toMatchObject({ query: "콜트", players: { items: [{ name: "콜트장인" }] }, brawlers: { items: [{ tier: "B" }] } });
});

test("한 묶음만 503 이면 그 묶음만 실패이고, 다시 시도는 실패한 것만 다시 묻는다", async () => {
  const { api, result } = await clubsFailed();
  const before = requestsOf(api).length;
  await act(async () => result.current.retry());
  await pass(1_500);
  // 한 번 더 받는 것까지다
  expect(requestsOf(api).slice(before)).toEqual([`GET ${CLUBS}`, `GET ${CLUBS}`]);
  expect(statuses(result.current.view!)).toEqual(["ok", "ok", "ok", "error"]);
  expect(result.current.retrying).toBe(false);
});

test("다시 시도하는 동안 앞 결과가 남고 버튼이 진행 중이다", async () => {
  let open!: () => void;
  const { replies, result } = await clubsFailed();
  const before = result.current.view;
  replies[CLUBS!] = () => new Promise<Response>((resolve) => (open = () => resolve(Response.json(REPLIES[CLUBS!]))));
  await act(async () => result.current.retry());
  await pass(1_000);
  expect(result.current).toMatchObject({ retrying: true, view: before });
  await act(async () => open());
  await pass(100);
  expect(result.current.retrying).toBe(false);
  expect(result.current.view).toMatchObject({ clubs: { status: "ok", items: [{ name: "콜트 연구회" }] } });
});

test("연결 없이 다시 시도하면 버튼이 풀린다", async () => {
  const { api, result } = await clubsFailed();
  await act(async () => onlineManager.setOnline(false));
  let answer!: (state: NetworkState) => void;
  jest.mocked(getNetworkStateAsync).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  const before = requestsOf(api).length;
  await act(async () => result.current.retry());
  expect(result.current.retrying).toBe(true);
  await act(async () => answer({ type: NetworkStateType.NONE, isConnected: false }));
  await pass(1_000);
  expect(result.current.retrying).toBe(false);
  expect(requestsOf(api)).toHaveLength(before);
});

test("당기면 넷과 통계를 한 번씩만 다시 받고, 받는 동안 앞 결과가 남는다", async () => {
  let open!: () => void;
  const replies: Replies = { ...REPLIES };
  const api = mockApi(replies);
  const { result } = await search("콜트");
  await pass(100);
  const before = result.current.view;
  replies[PLAYERS!] = () => new Promise<Response>((resolve) => (open = () => resolve(Response.json(REPLIES[PLAYERS!]))));
  const done = jest.fn();
  await act(async () => void result.current.refresh().then(done));
  await pass(100);
  expect(result.current.view).toBe(before);
  expect(done).not.toHaveBeenCalled();
  await act(async () => open());
  await pass(100);
  expect(requestsOf(api)).toEqual([...ALL, ...ALL]);
  expect(done).toHaveBeenCalledTimes(1);
  expect(result.current.view).toEqual(before);
});

test("다시 받지 못한 묶음은 받아 둔 것이 남는다", async () => {
  const replies: Replies = { ...REPLIES };
  mockApi(replies);
  const { result } = await search("콜트");
  await pass(100);
  const before = result.current.view;
  for (const path of Object.keys(REPLIES)) replies[path] = failing;
  await act(async () => void result.current.refresh());
  await pass(3_000);
  expect(result.current.view).toEqual(before);
});

test("가려지면 늦은 답을 버리고, 다시 보이면 받아 둔 것으로 채운다", async () => {
  let open!: () => void;
  const api = mockApi({ ...REPLIES, [PLAYERS!]: () => new Promise<Response>((resolve) => (open = () => resolve(Response.json(REPLIES[PLAYERS!])))) });
  const { result, rerender } = await search("콜트");
  await pass(100);
  shown = false;
  await rerender("콜트");
  await act(async () => open());
  await pass(1_000);
  expect(drawn).toEqual([]);
  shown = true;
  await rerender("콜트");
  await pass(100);
  expect(statuses(result.current.view!)).toEqual(["ok", "ok", "ok", "ok"]);
  expect(requestsOf(api)).toHaveLength(ALL.length);
});
