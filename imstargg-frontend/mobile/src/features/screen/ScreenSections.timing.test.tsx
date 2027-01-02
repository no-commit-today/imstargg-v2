import { act, fireEvent, screen } from "@testing-library/react-native";
import type { Ref } from "react";
import { ScrollView, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { Card } from "~/ds/Card";
import { motion } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { ScreenSections } from "./ScreenSections";

// 기기에서만 일어나는 차례를 흉내 낸다. 미리보기와 Jest 는 공유 값이 바로 바뀌고 미는 명령이 늘 새 화면 뒤에 온다
const mockUi: { late: boolean; jobs: (() => void)[] } = { late: false, jobs: [] };
/** 기기에서 JS 가 적은 공유 값은 UI 가 받아 적은 뒤에야 바뀐다. 그 전에 읽으면 옛 값이다. */
jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual("react-native-reanimated");
  const { useState } = jest.requireActual("react");
  const useSharedValue = (initial: unknown) => {
    const shared = actual.useSharedValue(initial);
    const [late] = useState(() => {
      const set = (value: unknown) => (mockUi.late ? void mockUi.jobs.push(() => shared.set(value)) : shared.set(value));
      return Object.defineProperty(Object.create(shared), "set", { value: set });
    });
    return late;
  };
  return new Proxy(actual, { get: (target, key) => (key === "useSharedValue" ? useSharedValue : target[key]) });
});

const LABELS = ["개요", "이기는 법", "이벤트", "빌드"];
const SECTIONS = ["matchups", "maps", "build"].map((key, i) => ({
  key,
  label: LABELS[i + 1]!,
  body: (title: Ref<HostInstance>) => <Card title={`${key} 제목`} titleRef={title}><View /></Card>,
}));

/** 상태 줄 40 을 뺀 본문의 높이. */
const FRAME = 875;
/** 제목이 목차 아래에 섰을 때 상태 줄 띠에서 떨어진 자리. */
const LANDED = 52;
let toPlace: jest.SpiedFunction<ScrollViewInstance["scrollTo"]>;
let heights: { head: number; matchups: number; maps: number; build: number };
/** 기기의 스크롤 자리와, 기기가 지금 세운 내용의 높이. */
let native: { y: number; content: number };

const scroller = () => screen.getByTestId("scroll");
/** 헤더 48 · 목차 44 · 절 앞의 사이 24 씩, 끝의 여백 32 와 제스처 막대 24 를 더한 것이다. */
const contentHeight = () => 48 + heights.head + 44 + 3 * 24 + heights.matchups + heights.maps + heights.build + 32 + 24;
/** 빌드의 제목이 상태 줄 띠에서 떨어진 자리. */
const buildFromTop = () => 48 + heights.head + 44 + 24 + heights.matchups + 24 + heights.maps + 24 - native.y;
async function layOut(next: Partial<typeof heights>) {
  Object.assign(heights, next);
  for (const [key, height] of Object.entries(next)) {
    await fireEvent(screen.getByTestId(key === "head" ? "screen-head" : `section-${key}`), "layout", { nativeEvent: { layout: { height } } });
  }
  await fireEvent(scroller(), "contentSizeChange", 412, contentHeight());
}
/** 기기가 여기까지 받은 명령대로 민다. 세워 둔 내용의 끝에서 멈춘다. */
async function push() {
  const orders = toPlace.mock.calls.splice(0) as unknown as [{ y: number }][];
  for (const [to] of orders) {
    const y = Math.min(to.y, native.content - FRAME);
    if (y === native.y) continue;
    native.y = y;
    await fireEvent.scroll(scroller(), {
      nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 412, height: native.content }, layoutMeasurement: { width: 412, height: FRAME } },
    });
  }
}
/** 몰려온 이벤트를 JS 가 이어서 처리한 뒤에야 UI 가 공유 값을 받아 적는다. 새 화면은 그 앞에 섰거나(기본), 명령을 다 들은 뒤에 선다. */
async function burst(work: () => Promise<unknown>, { screenLast = false } = {}) {
  mockUi.late = true;
  await work();
  mockUi.late = false;
  await act(async () => mockUi.jobs.splice(0).forEach((job) => job()));
  if (!screenLast) native.content = contentHeight();
  await push();
  native.content = contentHeight();
  await act(async () => jest.advanceTimersByTime(motion.bar));
  await push();
}
const press = (name: string) => fireEvent.press(screen.getByRole("tab", { name }));
const lit = () => LABELS.filter((name) => screen.queryByRole("tab", { name, selected: true }));

beforeEach(async () => {
  jest.useFakeTimers();
  toPlace = jest.spyOn((ScrollView as unknown as { prototype: ScrollViewInstance }).prototype, "scrollTo");
  heights = { head: 0, matchups: 0, maps: 0, build: 0 };
  native = { y: 0, content: 0 };
  await renderScreen(<ScreenSections menu="brawlers" parent label="목차" first={{ key: "overview", label: "개요" }} sections={SECTIONS} head={<View />} />);
  await fireEvent(scroller(), "layout", { nativeEvent: { layout: { height: FRAME } } });
  await burst(() => layOut({ head: 286, matchups: 832, maps: 236, build: 856 }));
});
afterEach(() => jest.useRealTimers());

test("누름과 새 높이가 한꺼번에 와도 누른 절을 따라간다", async () => {
  await burst(async () => {
    await press("빌드");
    await layOut({ maps: 296 });
  });
  expect([buildFromTop(), lit()]).toEqual([LANDED, ["빌드"]]);
});

test("앞서 누른 절이 있을 때 누름과 새 높이가 한꺼번에 오면 새로 누른 절로 간다", async () => {
  await burst(() => press("이기는 법"));
  await burst(async () => {
    await press("빌드");
    await layOut({ maps: 296 });
  });
  expect([buildFromTop(), lit()]).toEqual([LANDED, ["빌드"]]);
});

// 안드로이드는 한 그림에 몰린 것 가운데 명령을 먼저 듣고 화면을 나중에 세운다. 새 자리가 옛 끝보다 아래면 옛 끝에서 멈춘다
test("미는 명령이 새 화면보다 먼저 돌아도 누른 절에 선다", async () => {
  await burst(() => layOut({ matchups: 100, maps: 100, build: 300 }));
  await burst(() => press("빌드"));
  await burst(() => layOut({ matchups: 832, maps: 296, build: 856 }), { screenLast: true });
  expect([buildFromTop(), lit()]).toEqual([LANDED, ["빌드"]]);
});

test("끝에 걸린 짧은 절도 위의 것이 늘면 제자리다", async () => {
  await burst(() => layOut({ build: 664 }));
  await burst(() => press("빌드"));
  const before = buildFromTop();
  expect(before).toBeGreaterThan(LANDED);
  await burst(() => layOut({ maps: 296 }), { screenLast: true });
  expect(buildFromTop()).toBe(before);
});

test("머리만 늦게 늘어도 따라간다", async () => {
  await burst(() => press("빌드"));
  await burst(() => layOut({ head: 340 }), { screenLast: true });
  expect(buildFromTop()).toBe(LANDED);
});
