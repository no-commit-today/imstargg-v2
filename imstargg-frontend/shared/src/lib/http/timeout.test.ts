import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { env } from "@/lib/env";
import { apiFetch } from "./client";
import { NetworkError } from "./errors";

// 상한 시간은 모바일 앱만 정한다. 웹의 env 에는 없다.
beforeEach(() => {
  delete env.REQUEST_TIMEOUT_MS;
});
afterEach(() => {
  delete env.REQUEST_TIMEOUT_MS;
  vi.restoreAllMocks();
});

/** 신호가 끊길 때만 거절하는 서버. */
function neverAnswer() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );
}

it("웹은 받은 신호를 그대로 넘긴다", async () => {
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
  const { signal } = new AbortController();
  await apiFetch("/v1/x", { signal });
  expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBe(signal);
});

it("상한 시간이 지나면 네트워크 오류다", async () => {
  env.REQUEST_TIMEOUT_MS = 20;
  neverAnswer();
  await expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(NetworkError);
}, 1000);

it("본문을 받는 중에 상한 시간이 지나도 네트워크 오류다", async () => {
  env.REQUEST_TIMEOUT_MS = 20;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const body = new ReadableStream({
      start: (controller) => init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason)),
    });
    return new Response(body, { status: 200 });
  });
  await expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(NetworkError);
}, 1000);

it("본문을 받다가 상한 전에 끊겨도 네트워크 오류다", async () => {
  env.REQUEST_TIMEOUT_MS = 60_000;
  const cause = new TypeError("terminated");
  const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    const body = new ReadableStream({
      start: (controller) => controller.enqueue(new TextEncoder().encode('{"id":')),
      pull: (controller) => controller.error(cause),
    });
    return new Response(body, { status: 200 });
  });
  const error = await apiFetch("/v1/x").catch((e: unknown) => e);
  expect(error).toBeInstanceOf(NetworkError);
  expect((error as NetworkError).cause).toBe(cause);
  expect(fetchSpy.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
}, 1000);

it.each([
  ["JSON 이 아닌 200", "not json"],
  ["빈 본문의 200", ""],
])("%s 은 네트워크 오류로 바꾸지 않는다", async (_, body) => {
  env.REQUEST_TIMEOUT_MS = 60_000;
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(body, { status: 200 }));
  await expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(SyntaxError);
});

it("상한이 있어도 부른 쪽이 취소하면 끊긴다", async () => {
  env.REQUEST_TIMEOUT_MS = 60_000;
  const fetchSpy = neverAnswer();
  const controller = new AbortController();
  const request = apiFetch("/v1/x", { signal: controller.signal });
  controller.abort();
  await expect(request).rejects.toBeInstanceOf(NetworkError);
  const signal = fetchSpy.mock.calls[0]?.[1]?.signal;
  expect(signal?.aborted).toBe(true);
  expect(signal).not.toBe(controller.signal);
}, 1000);
