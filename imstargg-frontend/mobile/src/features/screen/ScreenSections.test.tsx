import { act, fireEvent, screen, userEvent } from "@testing-library/react-native";
import type { ComponentProps, Ref } from "react";
import { AccessibilityInfo, ScrollView, StyleSheet, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { Card } from "~/ds/Card";
import { motion } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { ScreenSections } from "./ScreenSections";

const drawn = jest.fn();
const SECTIONS = [
  { key: "matchups", label: "이기는 법" },
  { key: "maps", label: "이벤트" },
  { key: "build", label: "빌드" },
].map(({ key, label }) => ({
  key,
  label,
  body: (title: Ref<HostInstance>) => {
    drawn(key);
    return <Card title={`${label} 제목`} titleRef={title}><View /></Card>;
  },
}));
const LABELS = ["개요", "이기는 법", "이벤트", "빌드"];

/** 상태 줄 40 을 뺀 본문의 높이. */
const FRAME = 875;
let toPlace: jest.SpiedFunction<ScrollViewInstance["scrollTo"]>;
let heights: { head: number; matchups: number; maps: number; build: number };

const scroller = () => screen.getByTestId("scroll");
/** 헤더 48 · 목차 44 · 절 앞의 사이 24 씩, 끝의 여백 32 와 제스처 막대 24 를 더한 것이다. */
const contentHeight = () => 48 + heights.head + 44 + 3 * 24 + heights.matchups + heights.maps + heights.build + 32 + 24;
/** 바뀐 높이만 알린다. 미리보기는 크기가 그대로면 옮겨진 자리를 알리지 않는다. */
async function layOut(next: Partial<typeof heights>) {
  Object.assign(heights, next);
  for (const [key, height] of Object.entries(next)) {
    await fireEvent(screen.getByTestId(key === "head" ? "screen-head" : `section-${key}`), "layout", { nativeEvent: { layout: { height } } });
  }
  await fireEvent(scroller(), "contentSizeChange", 412, contentHeight());
  await act(async () => jest.advanceTimersByTime(motion.bar));
}
/** 스크롤이 이 자리에 왔다고 알리고 움직임을 끝까지 보낸다. */
async function arrive(y: number) {
  await fireEvent.scroll(scroller(), {
    nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 412, height: contentHeight() }, layoutMeasurement: { width: 412, height: FRAME } },
  });
  await act(async () => jest.advanceTimersByTime(motion.bar));
}
const press = (name: string) => fireEvent.press(screen.getByRole("tab", { name }));
/** 코드가 민 자리. 기기처럼 그 자리에 왔다고 알린다. */
async function placed() {
  const [to] = toPlace.mock.calls.at(-1)!;
  toPlace.mockClear();
  await arrive((to as { y: number }).y);
  return to;
}
const lit = () => LABELS.filter((name) => screen.queryByRole("tab", { name, selected: true }));
const shiftOf = (one: { props: { jestAnimatedStyle?: { value: { transform: [{ translateY: number }] } } } }) => one.props.jestAnimatedStyle!.value.transform[0].translateY;
const headerShift = () => shiftOf(screen.getByTestId("header").parent!);

/** 시안의 높이로 선 화면. 빌드 856 에 사이 24 와 접힌 랭킹 48 을 더해 끝이 1687 이다. */
async function open(props: Partial<ComponentProps<typeof ScreenSections>> = {}) {
  await renderScreen(<ScreenSections menu="brawlers" parent label="목차" first={{ key: "overview", label: "개요" }} sections={SECTIONS} head={<View />} {...props} />);
  await fireEvent(scroller(), "layout", { nativeEvent: { layout: { height: FRAME } } });
  await layOut({ head: 286, matchups: 832, maps: 296, build: 928 });
}

beforeEach(() => {
  jest.useFakeTimers();
  toPlace = jest.spyOn((ScrollView as unknown as { prototype: ScrollViewInstance }).prototype, "scrollTo");
  heights = { head: 0, matchups: 0, maps: 0, build: 0 };
});
afterEach(() => jest.useRealTimers());

test("제목이 선을 지나면 그 절이 켜지고, 절은 다시 그리지 않는다", async () => {
  await open();
  expect(lit()).toEqual(["개요"]);
  drawn.mockClear();
  for (const [to, name] of [[305, "개요"], [306, "이기는 법"], [1162, "이벤트"], [1482, "빌드"], [1481, "이벤트"], [0, "개요"]] as const) {
    await arrive(to);
    expect([to, lit()]).toEqual([to, [name]]);
  }
  expect(drawn).not.toHaveBeenCalled();
});

test("끝까지 내리면 짧은 끝 절이 켜진다", async () => {
  await open();
  await layOut({ build: 120 });
  const endY = contentHeight() - FRAME;
  await arrive(endY - 2);
  expect(lit()).toEqual(["이기는 법"]);
  await arrive(endY);
  expect(lit()).toEqual(["빌드"]);
  // 끝에 닿은 채로 값이 와 길어지면 끝이 아니다
  await layOut({ build: 928 });
  expect(lit()).toEqual(["이기는 법"]);
});

test("밀리지 않으면 첫 칸이다", async () => {
  await open();
  await layOut({ matchups: 120, maps: 120, build: 120 });
  await arrive(0);
  expect(lit()).toEqual(["개요"]);
});

test("붙은 사본도 같은 칸이 켜지고 읽히지 않는다", async () => {
  await open();
  await arrive(1206);
  const copy = screen.getByTestId("sticky", { includeHiddenElements: true });
  expect(shiftOf(copy)).toBe(0);
  expect(screen.getAllByRole("tab", { name: "이벤트", selected: true, includeHiddenElements: true })).toHaveLength(2);
  expect(screen.getAllByRole("tab", { name: "이벤트", selected: true })).toHaveLength(1);
});

test("누르면 절의 제목을 목차 아래에 두고 헤더를 숨긴다", async () => {
  await open();
  // 아래로 가도 위로 가도 미끄러지지 않고 같은 자리에 선다
  for (const [name, to] of [["빌드", 1526], ["이기는 법", 350], ["이벤트", 1206]] as const) {
    await press(name);
    expect([name, await placed()]).toEqual([name, { y: to, animated: false }]);
    expect([name, headerShift(), lit()]).toEqual([name, -48, [name]]);
  }
  await press("개요");
  expect(await placed()).toEqual({ y: 0, animated: false });
  expect([headerShift(), lit()]).toEqual([0, ["개요"]]);
});

// 닿지 못할 자리를 주면 기기가 끝에서 멈추고, 헤더는 올린 것으로 읽어 나와 제목을 덮는다
test("짧아서 목차 아래까지 오지 못하는 절은 끝에 두고 헤더를 숨긴다", async () => {
  await open();
  await layOut({ build: 744 });
  const endY = contentHeight() - FRAME;
  expect(endY).toBe(1526 - 23);
  await press("빌드");
  expect(await placed()).toEqual({ y: endY, animated: false });
  expect(headerShift()).toBe(-48);
});

test("조금만 밀리는 화면에서는 눌러도 헤더의 자리가 비지 않는다", async () => {
  await open();
  await layOut({ matchups: 120, maps: 120, build: 140 });
  expect(contentHeight() - FRAME).toBe(11);
  await press("빌드");
  expect(await placed()).toEqual({ y: 11, animated: false });
  expect(headerShift()).toBe(0);
});

test("위의 것이 늦게 와도 누른 절을 따라가고, 손으로 밀면 그친다", async () => {
  await open();
  await layOut({ matchups: 100, maps: 100, build: 300 });
  // 받는 중이라 짧아 끝까지만 간다
  await press("빌드");
  expect(await placed()).toEqual({ y: 131, animated: false });
  await layOut({ build: 928 });
  expect(await placed()).toEqual({ y: 598, animated: false });
  await layOut({ matchups: 832 });
  expect(await placed()).toEqual({ y: 1330, animated: false });
  await layOut({ maps: 296 });
  expect(await placed()).toEqual({ y: 1526, animated: false });
  expect([headerShift(), lit()]).toEqual([-48, ["빌드"]]);

  await arrive(1540);
  await layOut({ maps: 224 });
  expect(toPlace).not.toHaveBeenCalled();
});

// 끝에 걸린 절을 따라가면, 그 아래의 카드를 펼 때 누른 버튼이 위로 달아난다
test("절 안을 건드리면 따라가지 않는다", async () => {
  await open();
  await layOut({ build: 364 });
  await press("빌드");
  await placed();
  await fireEvent(scroller(), "touchStart", { nativeEvent: {} });
  await layOut({ build: 700 });
  expect(toPlace).not.toHaveBeenCalled();
});

// 새 높이가 온 뒤 그 자리로 밀 때까지 다른 절이 잠깐 켜지면 목차가 깜빡인다
test("누른 절에 머무는 동안에는 자리가 바뀌거나 끝에 닿아도 그 칸이 켜져 있다", async () => {
  await open();
  await layOut({ matchups: 100, maps: 100, build: 300 });
  await press("이기는 법");
  await placed();
  await press("이벤트");
  expect(await placed()).toEqual({ y: 131, animated: false });
  expect(lit()).toEqual(["이벤트"]);
  await layOut({ build: 928 });
  await placed();
  await layOut({ matchups: 832 });
  expect(lit()).toEqual(["이벤트"]);
});

// 내용이 줄면 기기가 끝으로 당기고, 브라우저는 보이던 것을 붙잡아 옮긴다. 잰 높이는 그 뒤에 온다
test("내용의 길이가 바뀌며 먼저 옮겨진 것은 손으로 민 것이 아니다", async () => {
  await open();
  await layOut({ build: 790 });
  await press("빌드");
  await placed();
  for (const [maps, moved, to] of [[224, 1477, 1454], [296, 1530, 1526]] as const) {
    heights.maps = maps;
    await arrive(moved);
    await layOut({ maps });
    expect(await placed()).toEqual({ y: to, animated: false });
  }
});

test("누르면 읽기 초점이 그 절의 제목으로 간다", async () => {
  await open();
  const focused = () => jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => [(target as unknown as { props: { children: string } }).props.children, event]);
  await press("이벤트");
  await act(async () => jest.runOnlyPendingTimers());
  expect(focused()).toEqual([["이벤트 제목", "focus"]]);
  // 따라가는 것은 초점을 옮기지 않는다
  await layOut({ matchups: 700 });
  await act(async () => jest.runOnlyPendingTimers());
  expect(focused()).toHaveLength(1);
});

test("당기면 부른다", async () => {
  const onRefresh = jest.fn(async () => undefined);
  await open({ onRefresh });
  const { props } = scroller().props.refreshControl;
  expect(props).toMatchObject({ refreshing: false, progressViewOffset: 48 });
  await act(async () => props.onRefresh());
  expect(onRefresh).toHaveBeenCalledTimes(1);
});

test("켜진 메뉴를 다시 누르면 맨 위로 가고, 누른 절을 놓는다", async () => {
  await open({ parent: false });
  await press("이벤트");
  await placed();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole("link", { name: "브롤러" }));
  expect(toPlace).toHaveBeenLastCalledWith({ y: 0, animated: true });
  toPlace.mockClear();
  await arrive(900);
  await layOut({ matchups: 700 });
  expect(toPlace).not.toHaveBeenCalled();
});

test("목차에 없는 것은 끝에 오고, 그 아래에 32 와 제스처 막대 자리를 비운다", async () => {
  await open({ children: <Card title="랭킹 TOP 5"><View /></Card> });
  expect(screen.getAllByRole("heading").map(({ props }) => props.children)).toEqual(["이기는 법 제목", "이벤트 제목", "빌드 제목", "랭킹 TOP 5"]);
  expect(StyleSheet.flatten(scroller().props.contentContainerStyle).paddingBottom).toBe(32 + 24);
});
