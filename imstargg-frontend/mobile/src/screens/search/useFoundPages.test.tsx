import { onlineManager, QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import type { ReactNode } from "react";
import type { PlayerResponse } from "@/domains/player/dto";
import { toPlayer, type Player } from "@/domains/player/model";
import { playerQueries } from "@/domains/player/queries";
import { pagedQueryOf } from "@/features/search/searchView";
import { buildQuery } from "@/lib/http/client";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { manyColts, searchReplies } from "../../../tests/setup/replies";
import { useFoundPages } from "./useFoundPages";
import { useSearchResult } from "./useSearchResult";

type Replies = Parameters<typeof mockApi>[0];
const pagePath = (offset: number, q = "콜트") => `/v1/player/search${buildQuery({ q, offset, limit: 20 })}`;
const [FIRST, SECOND] = [pagePath(0), pagePath(20)];
const names = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `콜트${from + i}`);
const failing = () => new Response(null, { status: 503 });
/** 열어 줄 때까지 기다리게 하는 답. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(() => Response.json(body)), open: () => act(async () => open()) };
}

let client: QueryClient;
beforeEach(() => {
  jest.useFakeTimers();
  client = createQueryClient();
});
afterEach(() => {
  client.clear();
  jest.useRealTimers();
});
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

/** 이 글을 찾고 첫 쪽이 온 데서 시작한다. replies 를 고치면 다음 답이 바뀐다. */
async function found(q: string, replies: Replies) {
  const api = mockApi(replies);
  /** 그려진 목록마다의 이름. */
  const drawn: string[][] = [];
  const { result } = await renderHook(
    () => {
      const { view, refresh } = useSearchResult(q);
      const first = view?.players.status === "ok" ? view.players.items : undefined;
      const pages = useFoundPages(playerQueries.search(view ? pagedQueryOf(view) : q), first);
      drawn.push(pages.items.map(({ name }) => name));
      return { ...pages, refresh };
    },
    { wrapper },
  );
  await pass(100);
  return { api, replies, result, drawn, shown: () => result.current.items.map(({ name }) => name) };
}
const COLTS = () => searchReplies("콜트", { players: manyColts.players(23) }, 20);

test("더 보기는 다음 20건을 한 번만 묻고 첫 쪽은 다시 묻지 않는다", async () => {
  const { api, result, shown } = await found("콜트", COLTS());
  expect(shown()).toEqual(names(1, 20));
  expect(result.current.more).toBe("ready");
  const before = requestsOf(api);
  expect(before.filter((line) => line === `GET ${FIRST}`)).toHaveLength(1);

  // 버튼이 잠기기 전에 두 번 눌렀다
  const added: boolean[] = [];
  await act(async () => [1, 2].forEach(() => void result.current.loadMore().then((one) => added.push(one))));
  await pass(100);
  expect(requestsOf(api)).toEqual([...before, `GET ${SECOND}`]);
  expect(added).toEqual([true, true]);
  expect(shown()).toEqual(names(1, 23));
  expect(result.current.more).toBeNull();
});

test.each(["#2PQ9L8YV", "2pq9l8yv"])("태그 검색도 첫 쪽을 이어 쓴다: %s", async (q) => {
  const players = manyColts.players(23);
  const { api, result, shown } = await found(q, { ...searchReplies(q, {}, 20), ...searchReplies("#2PQ9L8YV", { players }, 20) });
  expect(shown()).toEqual(names(1, 20));
  const before = requestsOf(api);
  await act(async () => void (await result.current.loadMore()));
  await pass(100);
  expect(requestsOf(api)).toEqual([...before, `GET ${pagePath(20, "#2PQ9L8YV")}`]);
  expect(shown()).toHaveLength(23);
});

test("다시 받는 동안 잠기고, 그사이 눌러도 다시 받기가 끊기지 않는다", async () => {
  const { api, replies, result, shown } = await found("콜트", COLTS());
  const again = held({ content: manyColts.players(21).slice(1), hasNext: true });
  replies[FIRST] = again.reply;
  await act(async () => void result.current.refresh());
  await pass(100);
  expect(result.current.more).toBe("busy");
  const before = requestsOf(api).length;
  await act(async () => void result.current.loadMore());
  await pass(100);
  expect(requestsOf(api)).toHaveLength(before);
  await again.open();
  await pass(100);
  expect(result.current.more).toBe("ready");
  expect(shown()).toEqual(names(2, 21));
});

test("다시 받으면 쪽이 한 번에 바뀌어 앞의 것과 섞이지 않는다", async () => {
  const { replies, result, drawn, shown } = await found("콜트", COLTS());
  await act(async () => void (await result.current.loadMore()));
  await pass(100);
  // 1등이 사라져 하나씩 당겨졌다
  const now = searchReplies("콜트", { players: manyColts.players(24).slice(1) }, 20);
  const second = held(now[SECOND]!);
  replies[FIRST] = now[FIRST]!;
  replies[SECOND] = second.reply;
  drawn.length = 0;
  await act(async () => void result.current.refresh());
  await pass(100);
  expect(shown()).toEqual(names(1, 23));
  await second.open();
  await pass(100);
  expect(shown()).toEqual(names(2, 24));
  expect(new Set(drawn.map((list) => `${list[0]} ~ ${list.at(-1)} (${list.length})`))).toEqual(new Set(["콜트1 ~ 콜트23 (23)", "콜트2 ~ 콜트24 (23)"]));
});

test("같은 태그가 두 쪽에 오면 한 줄이다", async () => {
  const [last, ...rest] = manyColts.players(23).slice(19);
  const replies = COLTS();
  const { result, shown } = await found("콜트", { ...replies, [SECOND]: { content: [{ ...last, name: "늦게 온 것" }, ...rest], hasNext: true } });
  const added: boolean[] = [];
  await act(async () => void added.push(await result.current.loadMore()));
  await pass(100);
  expect(shown()).toEqual(names(1, 23));

  // 다음 쪽이 모두 있던 것이면 새로 보인 줄이 없다
  client.clear();
  const twice = await found("콜트", { ...replies, [SECOND]: { content: manyColts.players(3), hasNext: false } });
  await act(async () => void added.push(await twice.result.current.loadMore()));
  await pass(100);
  expect(twice.shown()).toEqual(names(1, 20));
  expect(added).toEqual([true, false]);
});

test("실패해도 받은 줄이 남고 다시 시도하면 이어진다", async () => {
  const { api, replies, result, shown } = await found("콜트", { ...COLTS(), [SECOND]: failing });
  const added: boolean[] = [];
  await act(async () => void result.current.loadMore().then((one) => added.push(one)));
  await pass(500);
  expect(result.current.more).toBe("busy");
  await pass(1_000);
  expect(result.current.more).toBe("failed");
  expect(added).toEqual([false]);
  expect(shown()).toEqual(names(1, 20));

  const second = held(COLTS()[SECOND]!);
  replies[SECOND] = second.reply;
  const before = requestsOf(api).length;
  await act(async () => void result.current.loadMore().then((one) => added.push(one)));
  await pass(100);
  expect(result.current.more).toBe("retrying");
  await second.open();
  await pass(100);
  expect(requestsOf(api).slice(before)).toEqual([`GET ${SECOND}`]);
  expect(added).toEqual([false, true]);
  expect(shown()).toEqual(names(1, 23));
  expect(result.current.more).toBeNull();
});

test("다음 쪽을 받아도 첫 쪽을 받은 시각은 그대로고, 당겨서 다시 받으면 바뀐다", async () => {
  const { result, shown } = await found("콜트", COLTS());
  const receivedAt = () => client.getQueryState(playerQueries.search("콜트").queryKey)?.dataUpdatedAt;
  const first = receivedAt();
  await pass(10_000);
  await act(async () => void (await result.current.loadMore()));
  await pass(100);
  expect(shown()).toHaveLength(23);
  expect(receivedAt()).toBe(first);
  await act(async () => void result.current.refresh());
  await pass(100);
  expect(receivedAt()).toBeGreaterThan(first!);
});

test("연결이 끊긴 채 누르면 멈춘 것을 알리고 돌아오면 이어진다", async () => {
  const { api, result, shown } = await found("콜트", COLTS());
  const before = requestsOf(api).length;
  await act(async () => onlineManager.setOnline(false));
  // 누르기 전에는 그대로다
  expect(result.current.more).toBe("ready");
  const added: boolean[] = [];
  const press = () => act(async () => void result.current.loadMore().then((one) => added.push(one)));
  await press();
  await pass(100);
  expect(result.current.more).toBe("offline");

  // 연결을 다시 묻는다. 아직 없으면 그대로다
  jest.mocked(getNetworkStateAsync).mockResolvedValueOnce({ type: NetworkStateType.NONE, isConnected: false });
  await press();
  await pass(100);
  expect(result.current.more).toBe("offline");
  expect(requestsOf(api)).toHaveLength(before);

  await press();
  await pass(100);
  expect(requestsOf(api).slice(before)).toEqual([`GET ${SECOND}`]);
  expect(shown()).toEqual(names(1, 23));
  expect(result.current.more).toBeNull();
  // 새 줄이 붙은 것은 처음 누른 것이 안다
  expect(added.toSorted()).toEqual([false, false, true]);
});

test("받아 둔 쪽이 지워졌거나 0건이 되면 처음 받은 줄을 쓴다", async () => {
  const items = manyColts.players(2).map((player) => toPlayer(player as PlayerResponse));
  mockApi({ [FIRST]: { content: [], hasNext: false } });
  const { result } = await renderHook(() => useFoundPages(playerQueries.search("콜트"), items), { wrapper });
  expect(result.current).toMatchObject({ items, more: null });
  await pass(100);
  expect(client.getQueryData(playerQueries.search("콜트").queryKey)?.pages).toEqual([{ content: [], hasNext: false }]);
  expect(result.current).toMatchObject({ items, more: null });
});

test("받지 못했거나 0건인 묶음은 묻지 않고, 그사이 생긴 줄도 보이지 않는다", async () => {
  const api = mockApi(COLTS());
  const { result, rerender } = await renderHook((first: Player[] | undefined) => useFoundPages(playerQueries.search("콜트"), first), { wrapper });
  for (const first of [undefined, []]) {
    await rerender(first);
    await pass(100);
    expect(requestsOf(api)).toEqual([]);
    expect(result.current).toMatchObject({ items: [], more: null });
  }
  await act(async () => void (await client.fetchInfiniteQuery(playerQueries.search("콜트"))));
  await pass(100);
  expect(result.current).toMatchObject({ items: [], more: null });
});
