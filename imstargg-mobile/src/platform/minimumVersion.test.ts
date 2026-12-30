import { focusManager } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import published from "../../../imstargg-frontend/public/mobile/minimum-version.json";
import appConfig from "../../app.config.js";
import appJson from "../../app.json";
import { mockApi } from "../../tests/setup/api";
import { env } from "./env";
import { isOlder, MINIMUM_VERSION_URL, minimumOf, useOutdated } from "./minimumVersion";

const HOUR = 60 * 60_000;
const file = (android: string) => Response.json({ android, ios: "1.0.0" });
/** 앱을 내렸다 돌아온다. */
async function goAwayAndBack() {
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
}

beforeEach(() => {
  // Jest 의 expoConfig 는 비어 있다
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "1.0.0");
  jest.replaceProperty(Platform, "OS", "android");
});
afterEach(() => void jest.useRealTimers());

test("숫자로 견준다: 1.9.0 은 1.10.0 보다 낮다", () => {
  for (const [low, high] of [["1.9.0", "1.10.0"], ["1.0.9", "1.0.10"], ["0.9.9", "1.0.0"], ["1.10.10", "2.0.0"]] as const) {
    expect(isOlder(low, high)).toBe(true);
    expect(isOlder(high, low)).toBe(false);
    expect(isOlder(high, high)).toBe(false);
  }
});

test("자기 버전을 모르면 막지 않는다", () => {
  for (const version of ["", "1", "1.0", "1.0.0.0", "v1.0.0", "1.0.0-SNAPSHOT", " 1.0.0", "undefined"]) expect(isOlder(version, "99.0.0")).toBe(false);
});

test("최소 버전이 숫자 셋이 아니면 막지 않는다", () => {
  for (const minimum of ["", "2", "2.0", "2.0.0.0", "v2.0.0", "2.0.0-SNAPSHOT", "2.x.0", "２.0.0", "2.0.0\n"]) {
    expect(minimumOf({ android: minimum }, "android")).toBeNull();
    expect(isOlder("1.0.0", minimum)).toBe(false);
  }
});

test("모양이 다른 파일에는 최소 버전이 없다", () => {
  for (const body of [null, undefined, 2, true, "2.0.0", [], ["2.0.0"], {}, { ios: "2.0.0" }, { android: 2 }, { android: null }, { android: ["2.0.0"] }, { android: { minimum: "2.0.0" } }]) {
    expect(minimumOf(body, "android")).toBeNull();
  }
  expect(minimumOf({ android: "2.0.0", ios: "3.0.0", note: 1 }, "android")).toBe("2.0.0");
  expect(minimumOf({ android: "2.0.0", ios: "3.0.0", note: 1 }, "ios")).toBe("3.0.0");
});

test("웹에 둔 파일은 두 기기의 최소 버전을 담고 지금 앱보다 높지 않다", () => {
  const version = appConfig({ config: appJson.expo }).version!;
  // 숫자 셋이 아니면 앱이 제 버전을 몰라 아무도 막지 못한다
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  for (const os of ["android", "ios"]) {
    const minimum = minimumOf(published, os);
    expect(minimum).not.toBeNull();
    expect(isOlder(version, minimum!)).toBe(false);
  }
});

test("브라우저 미리보기에서는 묻지 않는다", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  const api = mockApi({ [MINIMUM_VERSION_URL]: () => file("2.0.0") });
  const { result } = await renderHook(useOutdated);
  await goAwayAndBack();
  expect(api).not.toHaveBeenCalled();
  expect(result.current).toBe(false);
});

test("기기에 남은 앞의 답을 쓰지 않는다", async () => {
  const api = mockApi({ [MINIMUM_VERSION_URL]: () => file("2.0.0") });
  const { result } = await renderHook(useOutdated);
  expect(result.current).toBe(true);
  expect(api.mock.calls).toEqual([["https://imstargg.com/mobile/minimum-version.json", expect.objectContaining({ headers: { "Cache-Control": "no-cache" } })]]);
});

test("상한 시간이 지난 요청은 끊고, 돌아오면 다시 읽는다", async () => {
  jest.replaceProperty(env, "REQUEST_TIMEOUT_MS", 30);
  const cut = jest.fn();
  const api = jest.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise((_resolve, reject) =>
        init!.signal!.addEventListener("abort", () => {
          cut();
          reject(init!.signal!.reason);
        }),
      ),
  );
  const { result } = await renderHook(useOutdated);
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 100))));
  expect(cut).toHaveBeenCalledTimes(1);
  expect(result.current).toBe(false);
  api.mockImplementation(async () => file("2.0.0"));
  await goAwayAndBack();
  expect(result.current).toBe(true);
});

test("늦게 온 앞의 답이 뒤의 답을 덮지 않는다", async () => {
  jest.useFakeTimers();
  let answerFirst!: (response: Response) => void;
  const replies = [new Promise<Response>((resolve) => (answerFirst = resolve)), Promise.resolve(file("2.0.0"))];
  const api = mockApi({ [MINIMUM_VERSION_URL]: () => replies.shift()! });
  const { result } = await renderHook(useOutdated);
  await act(async () => void jest.advanceTimersByTime(1_000));
  await goAwayAndBack();
  expect(result.current).toBe(true);
  await act(async () => answerFirst(file("1.0.0")));
  expect(result.current).toBe(true);
  // 뒤의 답을 물은 때부터 한 시간이다
  await act(async () => void jest.advanceTimersByTime(HOUR - 1));
  await goAwayAndBack();
  expect(api).toHaveBeenCalledTimes(2);
});
