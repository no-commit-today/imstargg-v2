import { focusManager, onlineManager, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { useRenewal } from "@/domains/renewal/queries";
import { NetworkError } from "@/lib/http/errors";
import { apiFetch } from "@/lib/http/client";
import { mockApi, requestsOf } from "../../tests/setup/api";
import { renderScreen } from "../../tests/setup/render";
import { env } from "./env";

function Probe(options: { staleTime?: number }) {
  const { data } = useQuery({ ...eventQueries.detail(1), ...options });
  return <Text>{data ? "받음" : "기다림"}</Text>;
}
const EVENT = { id: 1, mode: null, mapName: { en: "A", ko: "가" }, brawlStarsMapName: "A", mapImageUrl: null };

async function goAwayAndBack() {
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
}

test("앞으로 다시 나오면 새것이 아닌 조회만 다시 받는다", async () => {
  const api = mockApi({ "/v1/events/1": EVENT });
  const view = await renderScreen(<Probe />);
  await screen.findByText("받음");
  await goAwayAndBack();
  expect(api).toHaveBeenCalledTimes(1);
  await view.unmount();
  await renderScreen(<Probe staleTime={0} />);
  await screen.findByText("받음");
  await goAwayAndBack();
  await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
});

test("상한 시간이 지나면 네트워크 오류로 끝난다", async () => {
  jest.replaceProperty(env, "REQUEST_TIMEOUT_MS", 30);
  jest.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason))),
  );
  await expect(apiFetch("/v1/events/1")).rejects.toBeInstanceOf(NetworkError);
});

test("본문을 받는 중에 상한 시간이 지나도 네트워크 오류다", async () => {
  jest.replaceProperty(env, "REQUEST_TIMEOUT_MS", 30);
  jest.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const body = new ReadableStream({
      start: (c) => init!.signal!.addEventListener("abort", () => c.error(init!.signal!.reason)),
    });
    return new Response(body, { status: 200 });
  });
  await expect(apiFetch("/v1/events/1")).rejects.toBeInstanceOf(NetworkError);
});

test("본문을 받다가 끊기면 한 번 다시 받는다", async () => {
  let calls = 0;
  mockApi({
    "/v1/events/1": () => {
      calls += 1;
      if (calls > 1) return Response.json(EVENT);
      return new Response(new ReadableStream({ start: (c) => c.error(new TypeError("terminated")) }), { status: 200 });
    },
  });
  await renderScreen(<Probe />);
  expect(await screen.findByText("받음", undefined, { timeout: 3000 })).toBeOnTheScreen();
  expect(calls).toBe(2);
});

function Renewal() {
  const { trigger, triggering, triggerFailed } = useRenewal("player", "#2PP");
  return <Text onPress={trigger}>{triggering ? "갱신 중" : triggerFailed ? "갱신하지 못함" : "갱신"}</Text>;
}

test("연결 없이 누른 갱신은 바로 실패하고, 연결돼도 저절로 다시 보내지 않는다", async () => {
  onlineManager.setOnline(false);
  const path = "/v1/players/%232PP/renewal";
  const api = mockApi({ [path]: () => new Response(null, { status: 404 }), [`POST ${path}`]: () => Promise.reject(new TypeError("Network request failed")) });
  await renderScreen(<Renewal />);
  await act(async () => void (await fireEvent.press(screen.getByText("갱신"))));
  expect(await screen.findByText("갱신하지 못함")).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([`POST ${path}`]);
  await act(async () => onlineManager.setOnline(true));
  // 멈춰 있던 갱신 상태 조회는 이어진다
  await waitFor(() => expect(requestsOf(api)).toContain(`GET ${path}`));
  expect(requestsOf(api).filter((request) => request.startsWith("POST"))).toHaveLength(1);
  expect(screen.getByText("갱신하지 못함")).toBeOnTheScreen();
});
