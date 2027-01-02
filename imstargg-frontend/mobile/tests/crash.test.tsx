import { onlineManager, useQuery } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Platform, StatusBar, type HostInstance } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { routes } from "@/lib/routes";
import NotFound from "~/app/+not-found";
import { Button } from "~/ds/Button";
import { Dialog } from "~/ds/Dialog";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { HomeScreen } from "~/screens/home/HomeScreen";
import { mockApi, requestsOf } from "./setup/api";
import { homeReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const ERROR = "문제가 발생했어요";

/** 아직 없는 상세를 대신한다. 모드가 없는 이벤트를 받으면 그리다 멈춘다. 뿌리 레이아웃과 홈은 진짜다. */
function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const { data } = useQuery(eventQueries.detail(id));
  return (
    <ScreenScroll menu="events" parent>
      <Text type="title-2" role="heading">{data ? `${data.mode!.name} · ${data.mapName}` : "기다림"}</Text>
      <Button variant="secondary" ref={opener} onPress={() => setOpen(true)}>창 열기</Button>
      {open ? <Dialog title="이벤트 정보" opener={opener} onClose={() => setOpen(false)}><Broken /></Dialog> : null}
    </ScreenScroll>
  );
}
function Broken(): never {
  throw new Error("창 안에서 멈춘다");
}

const MODE = { id: 1, name: { en: "Gem Grab", ko: "젬 그랩" }, brawlStarsName: "gemGrab", iconUrl: null };
const event = (id: number, ko: string, mode: object | null) => ({ id, mode, mapName: { en: "A", ko }, brawlStarsMapName: "A", mapImageUrl: null });

let api: ReturnType<typeof mockApi>;
async function open(initialUrl: string, replies: Parameters<typeof mockApi>[0] = {}) {
  api = mockApi({ ...homeReplies(), "/v1/events/1": event(1, "가", MODE), "/v1/events/2": event(2, "나", null), ...replies });
  const { getPathname } = await openAt({ index: HomeScreen, "events/[id]": Detail, "+not-found": NotFound }, initialUrl);
  await wait(100);
  return getPathname;
}
async function go(id: number) {
  await act(async () => router.navigate(routes.event(id)));
  await wait(100);
}
const heading = (name: string) => screen.queryByRole("heading", { name });

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  // 경계가 잡은 오류도 React 가 콘솔에 적는다
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

test("화면 하나가 멈추면 그 화면만 오류이고 뒤로 가면 앞 화면이다", async () => {
  const pathname = await open("/");
  await go(1);
  await go(2);
  expect(heading(ERROR)).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "ImStarGG" })).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(pathname()).toBe("/events/1");
  await wait(100);
  expect(heading("젬 그랩 · 가")).toBeOnTheScreen();
  expect(heading(ERROR)).toBeNull();
});

test("다시 시도는 멈추게 한 값을 지우고 새로 받아 그린다", async () => {
  const answers = [event(2, "나", null), event(2, "나", MODE)];
  await open("/events/2", { "/v1/events/2": () => Response.json(answers.shift()) });
  expect(heading(ERROR)).toBeOnTheScreen();
  await press("button", "다시 시도");
  await wait(100);
  expect(heading("젬 그랩 · 나")).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual(["GET /v1/events/2", "GET /v1/events/2"]);
});

test("연결이 없을 때 멈춰도 오류다", async () => {
  await open("/");
  await go(2);
  await goBack();
  await act(async () => onlineManager.setOnline(false));
  // 받아 둔 값으로 다시 멈춘다
  await go(2);
  expect(heading(ERROR)).toBeOnTheScreen();
  expect(screen.getByRole("link", { name: "홈으로" })).toBeOnTheScreen();
});

test("홈으로는 쌓인 화면을 비운다", async () => {
  const pathname = await open("/");
  await go(1);
  await go(2);
  await press("link", "홈으로");
  expect(pathname()).toBe("/");
  expect(await goBack()).toBe(false);
});

test("창 안에서 멈추면 뿌리의 오류가 보이고 다시 시도하면 창이 닫힌 화면이다", async () => {
  const pathname = await open("/events/1");
  const bar = jest.spyOn(StatusBar, "pushStackEntry");
  const barStyle = () => bar.mock.calls.at(-1)![0].barStyle;
  await press("button", "창 열기");
  expect(heading(ERROR)).toBeOnTheScreen();
  expect(screen.queryByRole("link")).toBeNull();
  // 헤더가 없어 상태 줄이 밝은 바탕에 놓인다
  expect(barStyle()).toBe("dark-content");
  await press("button", "다시 시도");
  await wait(100);
  // 라우터는 떨어진 뿌리의 화면들을 지우므로 보던 화면이 아니라 홈부터 선다
  expect(pathname()).toBe("/");
  expect(heading("지금 진행 중")).toBeOnTheScreen();
  expect(heading("이벤트 정보")).toBeNull();
  expect(screen.getByRole("link", { name: "랭킹" })).toBeOnTheScreen();
  expect(barStyle()).toBe("light-content");
});

test("없는 주소에서 홈으로 가면 홈이고, 바로 열었어도 뒤로 가면 홈이다", async () => {
  const pathname = await open("/nope");
  expect(heading("페이지를 찾을 수 없어요")).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(pathname()).toBe("/");
  await go(1);
  await act(async () => router.navigate("/nope"));
  expect(heading("페이지를 찾을 수 없어요")).toBeOnTheScreen();
  await press("link", "홈으로");
  expect(pathname()).toBe("/");
  expect(await goBack()).toBe(false);
});
