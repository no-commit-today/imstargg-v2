import { act, fireEvent, screen } from "@testing-library/react-native";
import { Stack, usePathname, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform, StatusBar, type HostInstance } from "react-native";
import * as rootLayout from "~/app/_layout";
import BrawlersRoute from "~/app/brawlers";
import EventsRoute from "~/app/events";
import { Button } from "~/ds/Button";
import { Dialog } from "~/ds/Dialog";
import { MetricDescription } from "~/ds/MetricDescription";
import { Select } from "~/ds/Select";
import { RootProviders } from "~/features/root/RootProviders";
import { ScreenProviders } from "~/features/root/ScreenProviders";
import type { HeaderProps } from "~/features/screen/Header";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { createQueryClient } from "~/platform/queryClient";
import { HomeScreen } from "~/screens/home/HomeScreen";
import { mockApi, requestsOf } from "./setup/api";
import { eventsReplies, homeReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

// ds/motion 은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "reduceMotionChanged")!;
const reduceMotion = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));

const RANGES = [{ value: "t1000", label: "트로피 1,000+" }, { value: "mythic", label: "신화+" }];
const PICK_RATE = "전투 100판에 이 브롤러가 나온 횟수예요.";

/** 아직 없는 화면을 대신한다. 뿌리 레이아웃과 화면 틀은 진짜다. */
const page = (header: Omit<HeaderProps, "onPressCurrent">) =>
  function Page() {
    const router = useRouter();
    const opener = useRef<HostInstance>(null);
    const [open, setOpen] = useState(false);
    return (
      <ScreenScroll {...header}>
        <Button variant="secondary" role="link" onPress={() => router.push("/players/2PQ9L8YV")}>플레이어로</Button>
        <Button variant="secondary" role="link" onPress={() => router.navigate("/players/8GQU0RCJ")}>다른 플레이어로</Button>
        <Select label="티어 구간" value="t1000" options={RANGES} onValueChange={() => undefined} />
        <MetricDescription metric="픽률" text={PICK_RATE} />
        <Button variant="secondary" ref={opener} onPress={() => setOpen(true)}>전체 보기</Button>
        {open ? (
          <Dialog title="어려운 상대" opener={opener} onClose={() => setOpen(false)}>
            <Button variant="secondary" role="link" onPress={() => router.push("/brawlers/16000001")}>콜트</Button>
          </Dialog>
        ) : null}
      </ScreenScroll>
    );
  };
const ROUTES = {
  index: page({ menu: null, variant: "home" }),
  search: page({ menu: null, variant: "search" }),
  "brawlers/index": page({ menu: "brawlers" }),
  "brawlers/[id]": page({ menu: "brawlers", parent: true }),
  "events/index": page({ menu: "events" }),
  "events/[id]": page({ menu: "events", parent: true }),
  "rankings/index": page({ menu: "rankings" }),
  "players/[tag]": page({ menu: null }),
};

type Layout = Pick<typeof rootLayout, "default" | "unstable_settings">;
let router: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string, _layout: Layout = rootLayout) {
  router = await openAt({ ...ROUTES, _layout }, initialUrl);
}
/** 진짜 홈을 열고 카드가 올 때까지 기다린다. */
async function openHome() {
  mockApi(homeReplies());
  router = await openAt({ ...ROUTES, index: HomeScreen }, "/");
  await wait(100);
}
/** 새 화면이 뜨기 전에 두 번째 손가락이 닿는다. */
async function pressTwice(name: string | RegExp) {
  const link = screen.getByRole("link", { name });
  await act(async () => {
    await fireEvent.press(link);
    await fireEvent.press(link);
  });
}

test("상세를 셋 쌓고 메뉴를 누르면 그 목록이고, 뒤로 가면 홈이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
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
  await open("/");
  expect(await goBack()).toBe(false);
  expect(router.getPathname()).toBe("/");
});

test("창이 열려 있으면 뒤로 가기는 창만 닫는다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await press("link", "브롤러");
  await press("button", "전체 보기");
  expect(screen.getByRole("heading", { name: "어려운 상대" })).toBeOnTheScreen();
  expect(await goBack()).toBe(true);
  expect(screen.queryByRole("heading", { name: "어려운 상대" })).toBeNull();
  expect(router.getPathname()).toBe("/brawlers");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

// 창은 가려진 화면도 닫지만, 읽기 초점을 연 버튼으로 돌려보내지 않는 것은 주소로만 안다
test("창 안의 링크로 이동하면 창이 닫혀 있고, 읽기 초점이 앞 화면의 버튼으로 돌아가지 않는다", async () => {
  await open("/");
  await press("button", "전체 보기");
  await act(async () => jest.runOnlyPendingTimers());
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  await press("link", "콜트");
  await act(async () => jest.runOnlyPendingTimers());
  expect(router.getPathname()).toBe("/brawlers/16000001");
  expect(screen.queryByText("어려운 상대", { includeHiddenElements: true })).toBeNull();
  expect(focus).not.toHaveBeenCalled();
});

test("상태 줄의 글자는 밝다", async () => {
  const push = jest.spyOn(StatusBar, "pushStackEntry");
  await open("/");
  expect(push.mock.calls.map(([{ barStyle }]) => barStyle)).toEqual(["light-content"]);
});

test("상세로 바로 들어와도 아래에 홈이 있다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/brawlers/16000001");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("상세에서 켜진 메뉴를 누르면 그 목록이다", async () => {
  await open("/brawlers/16000001");
  await press("link", "브롤러");
  expect(router.getPathname()).toBe("/brawlers");
});

test("로고는 쌓인 화면을 비우고 홈으로 간다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await press("link", "랭킹");
  await press("link", "플레이어로");
  await press("link", "ImStarGG");
  expect(router.getPathname()).toBe("/");
  expect(await goBack()).toBe(false);
});

test("로고를 한 박자에 두 번 눌러도 홈이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await press("link", "랭킹");
  await press("link", "플레이어로");
  await pressTwice("ImStarGG");
  expect(router.getPathname()).toBe("/");
  expect(await goBack()).toBe(false);
});

// 홈에서만 본다. 상세에서 누르면 `push` 로도 한 장이라 드러나지 않는다
test("홈에서 메뉴를 한 박자에 두 번 눌러도 목록은 한 장이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await pressTwice("랭킹");
  expect(router.getPathname()).toBe("/rankings");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("홈의 카드를 한 박자에 두 번 눌러도 상세는 한 장이고, 뒤로 가면 홈이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await openHome();
  for (const [card, detail] of [[/^인기 급증, /, "/events/15001330"], [/^선더 프로그, /, "/brawlers/16000111"]] as const) {
    await pressTwice(card);
    expect(router.getPathname()).toBe(detail);
    expect(await goBack()).toBe(true);
    expect(router.getPathname()).toBe("/");
  }
  expect(await goBack()).toBe(false);
});

test("홈에서 온 목록은 다시 묻지 않는다", async () => {
  const api = mockApi(homeReplies());
  router = await openAt({ ...ROUTES, index: HomeScreen, "brawlers/index": () => <BrawlersRoute /> }, "/");
  await wait(100);
  const asked = requestsOf(api);
  await press("link", "브롤러 전체");
  expect(router.getPathname()).toBe("/brawlers");
  // 받아 둔 값이라 바로 보인다
  await press("link", /^선더 프로그, 투척수, 티어 S, /);
  expect(router.getPathname()).toBe("/brawlers/16000111");
  expect(requestsOf(api)).toEqual(asked);
});

test("이벤트 전체는 메뉴와 같은 목록이고 뒤로 가면 홈이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  mockApi({ ...homeReplies(), ...eventsReplies() });
  router = await openAt({ ...ROUTES, index: HomeScreen, "events/index": () => <EventsRoute /> }, "/");
  await wait(100);
  for (const name of ["이벤트", "이벤트 전체"]) {
    await press("link", name);
    await wait(100);
    expect(router.getPathname()).toBe("/events");
    expect(screen.getByRole("heading", { name: "현재 진행 중" })).toBeOnTheScreen();
    await pressTwice("뜨거운 감자, 하이스트");
    expect(router.getPathname()).toBe("/events/15000053");
    for (const path of ["/events", "/"]) {
      expect(await goBack()).toBe(true);
      expect(router.getPathname()).toBe(path);
    }
  }
  expect(await goBack()).toBe(false);
});

test("플레이어에서 다른 플레이어로 가면 새로 쌓이고, 두 번 눌러도 한 장이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await press("link", "플레이어로");
  await pressTwice("다른 플레이어로");
  expect(router.getPathname()).toBe("/players/8GQU0RCJ");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/players/2PQ9L8YV");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/");
});

test("검색은 지금 화면 위에 쌓이고, iOS 의 뒤로 버튼은 앞 화면으로 간다", async () => {
  await open("/");
  await press("link", "랭킹");
  await press("link", "통합 검색");
  expect(router.getPathname()).toBe("/search");
  await press("button", "뒤로");
  expect(router.getPathname()).toBe("/rankings");
});

test("검색을 두 번 이어 눌러도 한 장이고, 뒤로 한 번이면 앞 화면이다", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await open("/");
  await press("link", "랭킹");
  await pressTwice("통합 검색");
  expect(router.getPathname()).toBe("/search");
  expect(await goBack()).toBe(true);
  expect(router.getPathname()).toBe("/rankings");
});

test("움직임 줄이기면 화면을 옮길 때 미끄러지지 않는다", async () => {
  await open("/");
  await press("link", "랭킹");
  const animations = () => router.container.queryAll(({ type }) => type === "RNSScreen").map(({ props }) => props.stackAnimation);
  await reduceMotion(true);
  expect(animations()).toEqual(["none", "none"]);
  await reduceMotion(false);
  expect(animations()).toEqual(["default", "default"]);
});

/** 바로 아래의 화면은 멈추지 않는 뿌리. 멈추지 않아도 `screenLayout` 이 앞 화면의 창을 막는다. */
function KeepingLayout() {
  const [client] = useState(createQueryClient);
  return (
    <RootProviders client={client} location={usePathname()}>
      <Stack activityEnabled={2} screenLayout={({ children }) => <ScreenProviders>{children}</ScreenProviders>} screenOptions={{ headerShown: false }} />
    </RootProviders>
  );
}

describe.each([
  ["진짜 뿌리", rootLayout],
  ["바로 아래의 화면은 멈추지 않는 뿌리", { default: KeepingLayout, unstable_settings: rootLayout.unstable_settings }],
])("앞 화면에서 늦게 누른 창: %s", (_name, layout) => {
  const select = () => screen.getByRole("combobox", { name: "티어 구간, 트로피 1,000+" });
  const mark = () => screen.getByRole("button", { name: "픽률 설명" });
  const all = () => screen.getByRole("button", { name: "전체 보기" });
  /** 떠 있는 목록의 줄과 지표 설명과 대화상자의 수. 가려진 화면의 것도 센다. */
  const shown = () =>
    screen.queryAllByRole("radio", { includeHiddenElements: true }).length +
    [PICK_RATE, "어려운 상대"].flatMap((text) => screen.queryAllByText(text, { includeHiddenElements: true })).length;
  beforeEach(() => jest.replaceProperty(Platform, "OS", "android"));

  /** 새 화면에도 돌아온 화면에도 창이 없고, 돌아온 화면에서는 다시 열린다. */
  async function expectNoWindow(opener: typeof select) {
    expect(router.getPathname()).toBe("/players/2PQ9L8YV");
    expect(shown()).toBe(0);
    expect(await goBack()).toBe(true);
    expect(router.getPathname()).toBe("/");
    expect(shown()).toBe(0);
    await act(async () => void (await fireEvent.press(opener())));
    expect(shown()).toBeGreaterThan(0);
  }

  test("이동과 셀렉트를 한 박자에 눌러도 새 화면에도 돌아온 화면에도 목록이 없다", async () => {
    await open("/", layout);
    const [link, trigger] = [screen.getByRole("link", { name: "플레이어로" }), select()];
    await act(async () => {
      await fireEvent.press(link);
      await fireEvent.press(trigger);
    });
    await expectNoWindow(select);
  });

  test.each([["셀렉트를", select], ["물음표를", mark]])("이동이 끝난 뒤 앞 화면의 %s 눌러도 새 화면에도 돌아온 화면에도 목록이 없고 오류가 없다", async (_part, find) => {
    await open("/", layout);
    const left = find();
    await press("link", "플레이어로");
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await act(async () => void (await fireEvent.press(left)));
    // 창은 뜨면 키보드를 내린다. 잠깐도 뜨지 않아야 새 화면의 키보드가 남는다
    expect(dismiss).not.toHaveBeenCalled();
    await expectNoWindow(find);
  });

  test("이동이 끝난 뒤 앞 화면에서 연 대화상자는 새 화면에도 돌아온 화면에도 없다", async () => {
    await open("/", layout);
    const left = all();
    await press("link", "플레이어로");
    await act(async () => void (await fireEvent.press(left)));
    await expectNoWindow(all);
  });

  test("상세로 바로 들어와 아래에 깔린 홈에서도 창이 열린다", async () => {
    await open("/players/2PQ9L8YV", layout);
    expect(await goBack()).toBe(true);
    expect(router.getPathname()).toBe("/");
    await press("button", "픽률 설명");
    expect(shown()).toBe(1);
  });
});
