import { act, fireEvent, screen } from "@testing-library/react-native";
import { useRouter } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { useRef, useState } from "react";
import { BackHandler, Platform, type HostInstance } from "react-native";
import * as rootLayout from "~/app/_layout";
import { Button } from "~/ds/Button";
import { Dialog } from "~/ds/Dialog";
import { Text } from "~/ds/Text";
import type { HeaderProps } from "~/features/screen/Header";
import { ScreenScroll } from "~/features/screen/ScreenScroll";

jest.mock("expo-network", () => ({
  ...jest.requireActual("expo-network"),
  addNetworkStateListener: () => ({ remove: () => undefined }),
  getNetworkStateAsync: async () => ({ type: "WIFI", isConnected: true }),
}));

/** 아직 없는 화면을 대신한다. 뿌리 레이아웃과 화면 틀은 진짜다. */
const page = (header: Omit<HeaderProps, "onPressCurrent">) =>
  function Page() {
    const router = useRouter();
    const opener = useRef<HostInstance>(null);
    const [open, setOpen] = useState(false);
    return (
      <ScreenScroll {...header}>
        <Button variant="secondary" role="link" onPress={() => router.push("/players/2PQ9L8YV")}>플레이어로</Button>
        <Button variant="secondary" ref={opener} onPress={() => setOpen(true)}>전체 보기</Button>
        {open ? <Dialog title="어려운 상대" opener={opener} onClose={() => setOpen(false)}><Text type="data">콜트</Text></Dialog> : null}
      </ScreenScroll>
    );
  };
const ROUTES = {
  _layout: rootLayout,
  index: page({ menu: null, variant: "home" }),
  search: page({ menu: null, variant: "search" }),
  "brawlers/index": page({ menu: "brawlers" }),
  "brawlers/[id]": page({ menu: "brawlers", parent: true }),
  "rankings/index": page({ menu: "rankings" }),
  "players/[tag]": page({ menu: null }),
};

type Handler = Parameters<typeof BackHandler.addEventListener>[1];
let handlers: Handler[];
beforeEach(() => {
  handlers = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
  });
});

/** 기기의 뒤로 가기. 나중에 등록한 것부터 부르고 받으면 멈춘다. 아무도 받지 않으면(거짓) 앱을 나간다. */
async function goBack() {
  let taken = false;
  await act(async () => {
    taken = handlers.toReversed().some((handler) => handler({} as Parameters<Handler>[0]));
  });
  return taken;
}

let router: Awaited<ReturnType<typeof renderRouter>>;
async function openAt(initialUrl: string) {
  router = await renderRouter(ROUTES, { initialUrl });
}
const press = (role: "link" | "button", name: string) => act(async () => void (await fireEvent.press(screen.getByRole(role, { name }))));

test("상세를 셋 쌓고 메뉴를 누르면 그 목록이고, 뒤로 가면 홈이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/");
  await press("link", "랭킹");
  for (let i = 0; i < 3; i += 1) await press("link", "플레이어로");
  expect(router.getPathname()).toBe("/players/2PQ9L8YV");
  await press("link", "브롤러");
  expect(router.getPathname()).toBe("/brawlers");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("홈에서 뒤로 가면 앱이 받지 않는다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/");
  expect(await goBack()).toBe(false);
  expect(router.getPathname()).toBe("/");
});

test("창이 열려 있으면 뒤로 가기는 창만 닫는다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/");
  await press("link", "브롤러");
  await press("button", "전체 보기");
  expect(screen.getByRole("heading", { name: "어려운 상대" })).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(screen.queryByRole("heading", { name: "어려운 상대" })).toBeNull();
  expect(router.getPathname()).toBe("/brawlers");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("상세로 바로 들어와도 아래에 홈이 있다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/brawlers/16000001");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("상세에서 켜진 메뉴를 누르면 그 목록이다", async () => {
  await openAt("/brawlers/16000001");
  await press("link", "브롤러");
  expect(router.getPathname()).toBe("/brawlers");
});

test("로고는 쌓인 화면을 비우고 홈으로 간다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/");
  await press("link", "랭킹");
  await press("link", "플레이어로");
  await press("link", "ImStarGG");
  expect(router.getPathname()).toBe("/");
  expect(await goBack()).toBe(false);
});

test("검색은 지금 화면 위에 쌓이고, iOS 의 뒤로 버튼은 앞 화면으로 간다", async () => {
  await openAt("/");
  await press("link", "랭킹");
  await press("link", "통합 검색");
  expect(router.getPathname()).toBe("/search");
  await press("button", "뒤로");
  expect(router.getPathname()).toBe("/rankings");
});

test("검색을 두 번 이어 눌러도 한 장이고, 뒤로 한 번이면 앞 화면이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openAt("/");
  await press("link", "랭킹");
  // 새 화면이 뜨기 전에 두 번째 손가락이 닿는다
  const search = screen.getByRole("link", { name: "통합 검색" });
  await act(async () => {
    await fireEvent.press(search);
    await fireEvent.press(search);
  });
  expect(router.getPathname()).toBe("/search");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/rankings");
});
