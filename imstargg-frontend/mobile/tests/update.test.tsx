import { focusManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Platform } from "react-native";
import { routes } from "@/lib/routes";
import NotFound from "~/app/+not-found";
import AboutRoute from "~/app/about";
import BrawlersRoute from "~/app/brawlers";
import { env } from "~/platform/env";
import { MINIMUM_VERSION_URL } from "~/platform/minimumVersion";
import { HomeScreen } from "~/screens/home/HomeScreen";
import { mockApi, requestsOf } from "./setup/api";
import { brawlersReplies, homeReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const MINUTE = 60_000;
type Reply = Parameters<typeof mockApi>[0][string];

let api: ReturnType<typeof mockApi>;
/** 최소 버전에 `file` 로 답하는 앱을 연다. 뿌리 레이아웃과 화면은 진짜다. */
async function open(file: Reply, initialUrl = "/", index = HomeScreen) {
  api = mockApi({ ...homeReplies(), ...brawlersReplies(), [MINIMUM_VERSION_URL]: file });
  const { getPathname } = await openAt({ index, about: AboutRoute, "brawlers/index": () => <BrawlersRoute />, "+not-found": NotFound }, initialUrl);
  await wait(200);
  return getPathname;
}
const asked = () => api.mock.calls.filter(([url]) => url === MINIMUM_VERSION_URL).length;
const heading = (name: string) => screen.queryByRole("heading", { name });
const updating = () => heading("업데이트가 필요해요");

/** 앱을 내렸다 `ms` 뒤에 돌아온다. 내린 동안은 기기가 시계만 보내고 타이머를 돌리지 않는다. */
async function returnAfter(ms: number) {
  await act(async () => focusManager.setFocused(false));
  jest.setSystemTime(Date.now() + ms);
  await act(async () => focusManager.setFocused(true));
  await wait(200);
}

beforeEach(() => {
  // Jest 의 expoConfig 는 비어 있다
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "1.0.0");
  jest.replaceProperty(Platform, "OS", "android");
});

test.each(["/", "/brawlers", "/nope"])("낮은 버전이면 어느 주소로 켜도 안내만 보이고 뒤로 가면 나간다: %s", async (url) => {
  await open({ android: "1.0.1", ios: "1.0.0" }, url);
  expect(updating()).toBeOnTheScreen();
  for (const part of ["header", "footer", "scroll"]) expect(screen.queryByTestId(part)).toBeNull();
  expect(await goBack()).toBe(false);

  // 앱 링크로 다른 화면을 열어도, 조회가 낡을 만큼 떠났다 와도 그대로다
  const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const before = requestsOf(api);
  await act(async () => router.navigate(routes.brawlers()));
  await returnAfter(2 * MINUTE);
  expect(updating()).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual(before);
  expect(error).not.toHaveBeenCalled();
  expect(await goBack()).toBe(false);
});

const text = (body: string, status = 200) => () => new Response(body, { status });
test.each<[string, Reply]>([
  ["파일이 없다", text("<html></html>", 404)],
  ["서버 오류", () => Response.json({ android: "2.0.0" }, { status: 503 })],
  ["HTML", text("<html></html>")],
  ["빈 본문", text("")],
  ["배열", ["2.0.0"]],
  ["숫자", { android: 2 }],
  ["빈 글", { android: "" }],
  ["v 가 붙은 버전", { android: "v2.0.0" }],
  ["자릿수가 다른 버전", { android: "2.0" }],
  ["다른 기기의 것뿐", { ios: "2.0.0" }],
  ["연결 없음", () => Promise.reject(new TypeError("Network request failed"))],
  ["시간 초과", () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))],
])("읽지 못하면 막지 않는다: %s", async (_name, file) => {
  await open(file);
  expect(asked()).toBe(1);
  expect(updating()).toBeNull();
  expect(heading("지금 진행 중")).toBeOnTheScreen();
});

test.each(["1.0.0", "0.9.9"])("최소 버전이 지금보다 높지 않으면 막지 않는다: %s", async (android) => {
  await open({ android });
  expect(asked()).toBe(1);
  expect(updating()).toBeNull();
  expect(heading("지금 진행 중")).toBeOnTheScreen();
});

test("앱이 제 버전을 모르면 막지 않는다", async () => {
  jest.replaceProperty(env, "NEXT_PUBLIC_APP_VERSION", "");
  await open({ android: "99.0.0" });
  expect(updating()).toBeNull();
  expect(heading("지금 진행 중")).toBeOnTheScreen();
});

test("답이 오기 전에는 화면을 그대로 쓰고, 온 뒤에 안내가 뜬다", async () => {
  let answer!: (response: Response) => void;
  const pathname = await open(() => new Promise<Response>((resolve) => (answer = resolve)));
  expect(heading("지금 진행 중")).toBeOnTheScreen();
  await act(async () => router.navigate(routes.brawlers()));
  await wait(200);
  expect(pathname()).toBe("/brawlers");
  expect(updating()).toBeNull();
  await act(async () => answer(Response.json({ android: "2.0.0" })));
  expect(updating()).toBeOnTheScreen();
});

test("한 시간이 지나 돌아오면 다시 읽고 열린 창을 닫는다", async () => {
  let minimum = "1.0.0";
  await open(() => Response.json({ android: minimum }));
  await press("button", "태그 찾는 법");
  minimum = "1.1.0";
  await returnAfter(59 * MINUTE);
  expect(asked()).toBe(1);
  expect(screen.getByTestId("dialog")).toBeOnTheScreen();
  await returnAfter(MINUTE);
  expect(asked()).toBe(2);
  expect(updating()).toBeOnTheScreen();
  expect(screen.queryByTestId("dialog")).toBeNull();

  // 웹이 값을 되돌리면 홈부터 다시 선다
  minimum = "1.0.0";
  await returnAfter(60 * MINUTE);
  expect(updating()).toBeNull();
  expect(heading("지금 진행 중")).toBeOnTheScreen();
});

test("소개에서 창을 연 채 안내가 떠도 안내만 보이고 뒤로 가면 나간다", async () => {
  let minimum = "1.0.0";
  const pathname = await open(() => Response.json({ android: minimum }));
  await press("link", "소개");
  await wait(100);
  await press("button", "오픈소스 라이선스");
  expect(pathname()).toBe("/about");
  expect(screen.getByTestId("dialog")).toBeOnTheScreen();

  minimum = "1.1.0";
  await returnAfter(60 * MINUTE);
  expect(updating()).toBeOnTheScreen();
  expect(screen.queryByTestId("dialog")).toBeNull();
  expect(heading("면책 안내")).toBeNull();
  expect(await goBack()).toBe(false);

  // 웹이 값을 되돌리면 홈부터 다시 선다
  minimum = "1.0.0";
  await returnAfter(60 * MINUTE);
  expect(updating()).toBeNull();
  expect(screen.queryByTestId("dialog")).toBeNull();
  expect(heading("지금 진행 중")).toBeOnTheScreen();
  expect(await goBack()).toBe(false);
});

test("안내가 뜬 뒤에는 돌아올 때 읽지 못해도 안내가 남는다", async () => {
  const replies = [Response.json({ android: "2.0.0" }), new Response(null, { status: 503 })];
  await open(() => replies.shift()!);
  await returnAfter(MINUTE);
  expect(asked()).toBe(1);
  expect(updating()).toBeOnTheScreen();
  await returnAfter(60 * MINUTE);
  expect(asked()).toBe(2);
  expect(updating()).toBeOnTheScreen();
});

test("처음에 읽지 못했으면 돌아올 때 다시 읽는다", async () => {
  const replies = [Promise.reject(new TypeError("Network request failed")), Response.json({ android: "2.0.0" })];
  await open(() => replies.shift()!);
  expect(updating()).toBeNull();
  await returnAfter(1_000);
  expect(asked()).toBe(2);
  expect(updating()).toBeOnTheScreen();
});

test("화면이 멈춰도 안내가 뜬다", async () => {
  // 경계가 잡은 오류도 React 가 콘솔에 적는다
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  const Broken = () => {
    throw new Error("모르는 모양의 응답");
  };
  let answer!: (response: Response) => void;
  await open(() => new Promise<Response>((resolve) => (answer = resolve)), "/", Broken);
  expect(heading("문제가 발생했어요")).toBeOnTheScreen();
  await act(async () => answer(Response.json({ android: "2.0.0" })));
  expect(updating()).toBeOnTheScreen();
  expect(heading("문제가 발생했어요")).toBeNull();
});
