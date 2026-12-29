import { focusManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { routes } from "@/lib/routes";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { HomeScreen } from "~/screens/home/HomeScreen";
import { mockApi, requestsOf } from "./setup/api";
import { homeReplies } from "./setup/replies";
import { goBack, openAt, wait } from "./setup/router";

const MINUTE = 60_000;
/** 홈이 묻는 넷. */
const HOME = Object.keys(homeReplies()).map((path) => `GET ${path}`);
/** 60초가 지나 돌아온 홈이 묻는 것. 브롤러 목록은 한 시간 동안 새것이다. */
const HOME_AGAIN = HOME.filter((line) => line !== "GET /v1/brawlers");

/** 그릴 때마다 그 화면과 글을 적는다. */
const drawn = jest.fn<void, [id: string, text: string]>();
const drawnOf = (id: string) => drawn.mock.calls.filter(([of]) => of === id).map(([, text]) => text);

/** 아직 없는 상세를 대신한다. 뿌리 레이아웃과 홈은 진짜다. */
function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const client = useQueryClient();
  const { data, isError } = useQuery({ ...eventQueries.detail(id), staleTime: useFreshOnOpen() });
  const text = data?.mapName ?? (isError ? "실패" : "기다림");
  drawn(id, text);
  return (
    <ScreenScroll menu="events" parent onRefresh={() => client.invalidateQueries()}>
      <Text type="body-compact">{text}</Text>
    </ScreenScroll>
  );
}

const event = (id: number, ko: string) => ({ id, mode: null, mapName: { en: "A", ko }, brawlStarsMapName: "A", mapImageUrl: null });
const DETAILS = { "/v1/events/1": event(1, "가"), "/v1/events/2": event(2, "나"), "/v1/events/3": event(3, "다") };

let api: ReturnType<typeof mockApi>;
async function open(initialUrl: string, replies: Parameters<typeof mockApi>[0] = {}) {
  api = mockApi({ ...homeReplies(), ...DETAILS, ...replies });
  await openAt({ index: HomeScreen, "events/[id]": Detail }, initialUrl);
  await wait(100);
}
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  await wait(100);
  return requestsOf(api).slice(before);
}
const go = (id: number) => act(async () => router.navigate(routes.event(id)));
const focus = (on: boolean) => act(async () => focusManager.setFocused(on));
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(() => jest.replaceProperty(Platform, "OS", "android"));

test("셋을 쌓고 61초 뒤 앱으로 돌아오면 맨 위의 조회만 다시 받는다", async () => {
  await open("/");
  for (const id of [1, 2, 3]) await asked(() => go(id));
  await focus(false);
  await pass(61_000);
  expect(await asked(() => focus(true))).toEqual(["GET /v1/events/3"]);
});

test("상세로 바로 열면 아래의 홈은 묻지 않고, 뒤로 가면 그때 받는다", async () => {
  await open("/events/1");
  expect(requestsOf(api)).toEqual(["GET /v1/events/1"]);
  expect(await asked(goBack)).toEqual(HOME);
  expect(screen.getByRole("heading", { name: "지금 진행 중" })).toBeOnTheScreen();
});

test("뒤로 왔을 때 60초 안이면 받지 않고 지났으면 받는다", async () => {
  await open("/");
  await asked(() => go(1));
  await pass(50_000);
  expect(await asked(goBack)).toEqual([]);
  await asked(() => go(1));
  await pass(11_000);
  expect(await asked(goBack)).toEqual(HOME_AGAIN);
});

test("6분 떠났다 와도 첫 그림에 값이 있다", async () => {
  await open("/events/1");
  await asked(() => go(2));
  await pass(6 * MINUTE);
  drawn.mockClear();
  expect(await asked(goBack)).toEqual(["GET /v1/events/1"]);
  expect(new Set(drawnOf("1"))).toEqual(new Set(["가"]));
});

test("닫고 60초 안에 다시 열면 첫 그림에 앞 값이 있고 요청이 하나 더 간다", async () => {
  await open("/");
  await asked(() => go(1));
  await asked(goBack);
  drawn.mockClear();
  expect(await asked(() => go(1))).toEqual(["GET /v1/events/1"]);
  expect(new Set(drawnOf("1"))).toEqual(new Set(["가"]));
});

/** 앱을 내린 사이 요청이 끊긴다. 그 앞의 요청에는 `before` 로 답하고, 돌아온 뒤에는 값이 온다. */
async function cutWhileAway(...before: Response[]) {
  let cut!: () => void;
  const hanging = () => new Promise<Response>((_resolve, reject) => (cut = () => reject(new TypeError("Network request failed"))));
  const replies = [...before.map((response) => () => response), hanging];
  await open("/events/1", { "/v1/events/1": () => replies.shift()?.() ?? Response.json(DETAILS["/v1/events/1"]) });
  // 다시 받기까지 1초를 쉰다
  await wait(1_000);
  expect(requestsOf(api)).toHaveLength(before.length + 1);
  await focus(false);
  // 내린 동안은 다시 묻지 않는다
  expect(
    await asked(async () => {
      cut();
      await pass(6 * MINUTE);
    }),
  ).toEqual([]);
  expect(await asked(() => focus(true))).toEqual(["GET /v1/events/1"]);
  expect(new Set(drawnOf("1"))).toEqual(new Set(["기다림", "가"]));
}

test("받는 중에 앱을 내려 요청이 끊겨도, 돌아오면 이어서 받고 오류가 한 번도 비치지 않는다", () => cutWhileAway());

test("503 뒤 다시 받는 중에 앱을 내려 끊겨도, 돌아오면 이어서 받고 오류가 한 번도 비치지 않는다", () =>
  cutWhileAway(new Response(null, { status: 503 })));

test("당기면 보이는 것을 다시 받고 가려진 앞 화면은 돌아왔을 때 받는다", async () => {
  await open("/");
  await asked(() => go(1));
  const pull = () => act(async () => screen.getByTestId("scroll").props.refreshControl.props.onRefresh());
  expect(await asked(pull)).toEqual(["GET /v1/events/1"]);
  expect(await asked(goBack)).toEqual(HOME);
});
