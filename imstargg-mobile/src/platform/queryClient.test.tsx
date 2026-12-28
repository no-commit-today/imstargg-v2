import { focusManager, useQuery } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { NetworkError } from "@/lib/http/errors";
import { apiFetch } from "@/lib/http/client";
import { mockApi } from "../../tests/setup/api";
import { renderScreen } from "../../tests/setup/render";
import { env } from "./env";

afterEach(() => focusManager.setFocused(undefined));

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
