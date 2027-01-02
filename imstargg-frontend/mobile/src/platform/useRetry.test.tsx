import {
  focusManager,
  keepPreviousData,
  onlineManager,
  QueryClientProvider,
  QueryObserver,
  useInfiniteQuery,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { Activity, type ReactNode } from "react";
import { eventQueries } from "@/domains/event/queries";
import { playerQueries } from "@/domains/player/queries";
import { renewalQueries } from "@/domains/renewal/queries";
import { mockApi } from "../../tests/setup/api";
import { createQueryClient } from "./queryClient";
import { useRetry } from "./useRetry";

const event = (id: number, ko: string) => ({ id, mode: null, mapName: { en: "A", ko }, brawlStarsMapName: "A", mapImageUrl: null });
const missing = () => new Response(null, { status: 404 });
const NONE: NetworkState = { type: NetworkStateType.NONE, isConnected: false };

let client: QueryClient;
/** 화면이 보이는가. 바꾼 뒤 다시 그린다. */
let shown: boolean;
beforeEach(() => {
  client = createQueryClient();
  shown = true;
});
afterEach(() => client.clear());

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>
    <Activity mode={shown ? "visible" : "hidden"}>{children}</Activity>
  </QueryClientProvider>
);
/** 이벤트 하나를 받는 화면. 조건(id)이 바뀌면 앞 조건의 값이 깔린다. */
const showEvent = (initial: number) =>
  renderHook(
    (id: number) => {
      const query = useQuery({ ...eventQueries.detail(id), placeholderData: keepPreviousData });
      return { ...useRetry(query), isError: query.isError };
    },
    { wrapper, initialProps: initial },
  );
/** 늦은 답. `open` 을 부를 때 온다. */
function gate() {
  let open!: (response: Response) => void;
  const reply = new Promise<Response>((resolve) => (open = resolve));
  return { reply: () => reply, open: (response: Response) => act(async () => open(response)) };
}

test("연결이 없으면 실패가 아니라 `offline` 이고, 다시 시도는 연결을 물어 이어서 받는다", async () => {
  onlineManager.setOnline(false);
  const api = mockApi({ "/v1/events/1": event(1, "가") });
  const { result } = await showEvent(1);
  expect(result.current).toMatchObject({ offline: true, failed: false, retrying: false, data: undefined });

  let answer!: (state: NetworkState) => void;
  jest.mocked(getNetworkStateAsync).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ offline: true, failed: false, retrying: true });
  expect(api).not.toHaveBeenCalled();

  await act(async () => answer({ type: NetworkStateType.WIFI, isConnected: true }));
  await waitFor(() => expect(result.current.data?.mapName).toBe("가"));
  expect(result.current).toMatchObject({ offline: false, failed: false, retrying: false });
});

test("물어도 연결이 없으면 버튼이 다시 눌린다", async () => {
  onlineManager.setOnline(false);
  jest.mocked(getNetworkStateAsync).mockResolvedValue(NONE);
  const { result } = await showEvent(1);
  for (const times of [1, 2]) {
    await act(async () => result.current.retry());
    expect(getNetworkStateAsync).toHaveBeenCalledTimes(times);
    expect(result.current).toMatchObject({ offline: true, retrying: false });
  }
});

test("누른 다시 시도가 끝날 때까지 `failed` 와 `retrying` 이 남는다", async () => {
  let reply: () => Response | Promise<Response> = missing;
  mockApi({ "/v1/events/1": () => reply() });
  const { result } = await showEvent(1);
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.retrying).toBe(false);

  const again = gate();
  reply = again.reply;
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ failed: true, retrying: true });
  await again.open(missing());
  await waitFor(() => expect(result.current).toMatchObject({ failed: true, retrying: false }));

  const last = gate();
  reply = last.reply;
  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ failed: true, retrying: true });
  await last.open(Response.json(event(1, "가")));
  await waitFor(() => expect(result.current).toMatchObject({ failed: false, retrying: false, data: { mapName: "가" } }));
});

test("다시 시도하는 중에 떠났다 돌아오면 실패가 아니다", async () => {
  let reply: () => Response | Promise<Response> = missing;
  const api = mockApi({ "/v1/events/1": () => reply() });
  const { result, rerender } = await showEvent(1);
  await waitFor(() => expect(result.current.failed).toBe(true));
  reply = gate().reply;
  await act(async () => result.current.retry());
  expect(result.current.retrying).toBe(true);

  shown = false;
  await rerender(1);
  const back = gate();
  reply = back.reply;
  shown = true;
  await rerender(1);
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
  expect(result.current).toMatchObject({ failed: false, retrying: false });
  await back.open(Response.json(event(1, "가")));
  await waitFor(() => expect(result.current.data?.mapName).toBe("가"));
});

test("실패한 뒤 연결이 끊기면 `offline` 이고 `failed` 는 거짓이다", async () => {
  mockApi({ "/v1/events/1": missing });
  const { result } = await showEvent(1);
  await waitFor(() => expect(result.current.failed).toBe(true));
  await act(async () => onlineManager.setOnline(false));
  expect(result.current).toMatchObject({ offline: true, failed: false, retrying: false, isError: true });
});

test("저절로 다시 받는 동안은 실패가 아니다", async () => {
  let reply: () => Response | Promise<Response> = missing;
  const api = mockApi({ "/v1/events/1": () => reply() });
  const { result } = await showEvent(1);
  await waitFor(() => expect(result.current.failed).toBe(true));
  reply = gate().reply;
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
  await waitFor(() => expect(result.current).toMatchObject({ offline: false, failed: false, retrying: false, data: undefined }));
  expect(api).toHaveBeenCalledTimes(2);
});

test("값이 있으면 다시 받다 503 이 와도 실패가 아니다", async () => {
  let reply = () => Response.json(event(1, "가"));
  mockApi({ "/v1/events/1": () => reply() });
  const { result } = await showEvent(1);
  await waitFor(() => expect(result.current.data?.mapName).toBe("가"));
  reply = () => new Response(null, { status: 503 });
  await act(async () => client.refetchQueries());
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current).toMatchObject({ offline: false, failed: false, retrying: false, data: { mapName: "가" } });
});

test("`null` 은 값이다", async () => {
  mockApi({ "/v1/players/%232PP/renewal": missing });
  const { result } = await renderHook(() => useRetry(useQuery(renewalQueries.get("player", "#2PP"))), { wrapper });
  await waitFor(() => expect(result.current.data).toBeNull());
  await act(async () => onlineManager.setOnline(false));
  expect(result.current).toMatchObject({ offline: false, failed: false, data: null });
});

test("앞 조건의 값은 다시 시도하는 동안 숨긴다", async () => {
  const first = gate();
  let reply = first.reply;
  mockApi({ "/v1/events/1": event(1, "가"), "/v1/events/2": () => reply() });
  const { result, rerender } = await showEvent(1);
  await waitFor(() => expect(result.current.data?.mapName).toBe("가"));
  await rerender(2);
  // 처음 받는 동안에는 앞 조건의 값이 깔린다
  expect(result.current).toMatchObject({ failed: false, data: { mapName: "가" } });
  await first.open(missing());
  await waitFor(() => expect(result.current.failed).toBe(true));
  reply = gate().reply;
  await act(async () => result.current.retry());
  // 조회가 다시 기다림이 되어 앞 조건의 값을 깔 때까지 기다린다
  await waitFor(() => expect(result.current.isError).toBe(false));
  expect(result.current).toMatchObject({ failed: true, retrying: true, data: undefined });
});

test("앞 조건의 값만 있고 연결이 없으면 `offline` 이고 그 값을 숨긴다", async () => {
  mockApi({ "/v1/events/1": event(1, "가") });
  const { result, rerender } = await showEvent(1);
  await waitFor(() => expect(result.current.data?.mapName).toBe("가"));
  await act(async () => onlineManager.setOnline(false));
  expect(result.current).toMatchObject({ offline: false, data: { mapName: "가" } });
  await rerender(2);
  expect(result.current).toMatchObject({ offline: true, failed: false, data: undefined });
});

test("조건이 바뀌면 앞 조건의 다시 시도가 따라오지 않는다", async () => {
  let reply: () => Response | Promise<Response> = missing;
  const next = gate();
  mockApi({ "/v1/events/1": () => reply(), "/v1/events/2": next.reply });
  // 다른 카드도 보는 조회라 조건을 떠나도 앞의 다시 시도가 끊기지 않는다
  const leave = new QueryObserver(client, eventQueries.detail(1)).subscribe(() => undefined);
  const { result, rerender } = await showEvent(1);
  await waitFor(() => expect(result.current.failed).toBe(true));
  reply = gate().reply;
  await act(async () => result.current.retry());
  expect(result.current.retrying).toBe(true);
  await rerender(2);
  expect(result.current).toMatchObject({ failed: false, retrying: false });
  await next.open(missing());
  await waitFor(() => expect(result.current).toMatchObject({ failed: true, retrying: false }));
  leave();
});

test("무한 쿼리도 받는다", async () => {
  let reply = missing;
  mockApi({ "/v1/player/search?q=a&offset=0&limit=20": () => reply() });
  const { result } = await renderHook(() => useRetry(useInfiniteQuery(playerQueries.search("a"))), { wrapper });
  await waitFor(() => expect(result.current.failed).toBe(true));
  reply = () => Response.json({ content: [], hasNext: false });
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
  expect(result.current).toMatchObject({ failed: false, retrying: false });
});
