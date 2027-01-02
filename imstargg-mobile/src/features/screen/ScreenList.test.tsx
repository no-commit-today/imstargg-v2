import { onlineManager, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Activity, useCallback, useEffect, useState } from "react";
import { AccessibilityInfo, DeviceEventEmitter, FlatList, StyleSheet } from "react-native";
import { queryKeys } from "@/domains/queryKeys";
import { Button } from "~/ds/Button";
import { Text } from "~/ds/Text";
import { motion } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { ScreenList } from "./ScreenList";
import { ScreenScroll } from "./ScreenScroll";

// ds/motion 은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "reduceMotionChanged")!;
const reduceMotion = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));

const head = <Text type="title-2" role="heading">트로피 랭킹</Text>;
const renderSticky = (stuck: boolean) => <Button variant="text" onPress={jest.fn()}>{stuck ? "붙은 정렬" : "정렬"}</Button>;
const rows = { data: [1, 2, 3], keyExtractor: String, renderItem: ({ item }: { item: number }) => <Text type="body-compact">{`${item}위`}</Text> };

const SCREENS = {
  ScreenList: <ScreenList menu="rankings" head={head} renderSticky={renderSticky} {...rows} />,
  ScreenScroll: <ScreenScroll menu="rankings" head={head} />,
};

/** 스크롤을 이 자리로 옮기고, 움직임이 이만큼(ms) 지난 뒤를 본다. */
async function scrollTo(y: number, after: number = motion.bar) {
  await fireEvent.scroll(screen.getByTestId("scroll"), {
    nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 412, height: 2000 }, layoutMeasurement: { width: 412, height: 800 } },
  });
  await act(async () => jest.advanceTimersByTime(after));
}
/** 움직이는 값은 style 에 처음 값만 남는다. */
const shiftOf = (one: { props: { jestAnimatedStyle?: { value: { transform: [{ translateY: number }] } } } }) => one.props.jestAnimatedStyle!.value.transform[0].translateY;
const headerShift = () => shiftOf(screen.getByTestId("header").parent!);
const copy = () => screen.getByTestId("sticky", { includeHiddenElements: true });
const pull = () => screen.getByTestId("scroll").props.refreshControl.props;

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await reduceMotion(false);
  jest.useRealTimers();
});

test("머리줄이 붙는 자리를 지나면 사본이 보이고 읽히지 않는다", async () => {
  await renderScreen(SCREENS.ScreenList);
  await fireEvent(screen.getByTestId("screen-head"), "layout", { nativeEvent: { layout: { height: 128 } } });
  // 머리줄은 내용의 176(헤더 자리 48 + 128)에 있다. 내리면 헤더가 숨어 상태 줄 아래에, 올리면 나온 헤더 아래에 붙는다
  for (const [y, stuck] of [[0, false], [176, false], [177, true], [400, true], [392, true], [129, true], [128, false]] as const) {
    await scrollTo(y);
    expect([y, shiftOf(copy()) === 0]).toEqual([y, stuck]);
  }
  expect(copy()).toHaveProp("aria-hidden", true);
  expect(copy()).toHaveProp("collapsable", false);
  expect(screen.getByRole("button", { name: "정렬" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "붙은 정렬" })).toBeNull();
  expect(screen.getByRole("button", { name: "붙은 정렬", includeHiddenElements: true })).toBeOnTheScreen();
});

test("붙지 않은 사본은 누를 수 없게 화면 밖에 있다", async () => {
  await renderScreen(SCREENS.ScreenList);
  expect(shiftOf(copy())).toBeLessThan(-1000);
});

describe.each(Object.entries(SCREENS))("%s", (_name, ui) => {
  test("헤더는 200ms 에 걸쳐 숨고 나온다", async () => {
    await renderScreen(ui);
    expect(headerShift()).toBe(0);
    await scrollTo(300, motion.bar / 2);
    expect(headerShift()).toBeLessThan(0);
    expect(headerShift()).toBeGreaterThan(-48);
    await scrollTo(301);
    expect(headerShift()).toBe(-48);
    await scrollTo(290);
    expect(headerShift()).toBe(0);
  });

  test("움직임 줄이기면 바로 숨는다. 켜 둔 채 바꿔도 따른다", async () => {
    await renderScreen(ui);
    await reduceMotion(true);
    await scrollTo(300, 1);
    expect(headerShift()).toBe(-48);
  });

  // 가려지면 Reanimated 가 움직임을 그 자리에서 그친다
  test("헤더가 움직이는 사이 다른 화면에 덮였다 돌아오면 끝까지 가 있다", async () => {
    let cover!: (covered: boolean) => Promise<void>;
    function Covered() {
      const [covered, set] = useState(false);
      useEffect(() => void (cover = (on) => act(async () => set(on))), []);
      return <Activity mode={covered ? "hidden" : "visible"}>{ui}</Activity>;
    }
    await renderScreen(<Covered />);
    await scrollTo(300);
    // 나오다가 덮이고, 그다음에는 숨다가 덮인다
    for (const [y, end] of [[290, 0], [350, -48]] as const) {
      await scrollTo(y, motion.bar / 4);
      await cover(true);
      await act(async () => jest.advanceTimersByTime(1_000));
      await cover(false);
      await act(async () => jest.advanceTimersByTime(1_000));
      expect([y, headerShift()]).toEqual([y, end]);
    }
  });

  // 안드로이드는 키보드가 떠도 창이 줄지 않는다. 틀을 줄여야 가린 줄까지 밀리고, 적는 칸이 스스로 보이는 자리로 온다
  test("키보드가 뜨면 본문이 그만큼 줄고, 내리면 되돌아온다", async () => {
    await renderScreen(ui);
    const space = () => StyleSheet.flatten(screen.getByTestId("screen-body").props.style).marginBottom;
    expect(space()).toBe(0);
    for (const height of [300, 340]) {
      await act(async () => DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height } }));
      // 키보드의 높이에는 제스처 막대의 자리 24 가 들지 않는다
      expect(space()).toBe(height + 24);
    }
    await act(async () => DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0 } }));
    expect(space()).toBe(0);
  });

  test("키보드가 떠 있어도 첫 누름이 먹고, 밀기 시작하면 키보드를 내린다", async () => {
    await renderScreen(ui);
    expect(screen.getByTestId("scroll")).toHaveProp("keyboardShouldPersistTaps", "handled");
    expect(screen.getByTestId("scroll")).toHaveProp("keyboardDismissMode", "on-drag");
  });
});

test("켜진 메뉴를 다시 누르면 맨 위로", async () => {
  const toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
  await renderScreen(SCREENS.ScreenList);
  await fireEvent.press(screen.getByRole("link", { name: "랭킹" }));
  expect(toOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
});

test("당기면 다시 조회하고, 실패해도 끝나면 멈춘다", async () => {
  let end!: { resolve: () => void; reject: () => void };
  const onRefresh = jest.fn(() => new Promise<void>((resolve, reject) => (end = { resolve, reject })));
  await renderScreen(<ScreenList menu="rankings" {...rows} onRefresh={onRefresh} />);
  // 동그라미는 헤더 아래에서 나온다
  expect(pull()).toMatchObject({ refreshing: false, progressViewOffset: 48 });
  for (const settle of ["resolve", "reject"] as const) {
    await act(async () => pull().onRefresh());
    expect(pull().refreshing).toBe(true);
    await act(async () => end[settle]());
    expect(pull().refreshing).toBe(false);
  }
  expect(onRefresh).toHaveBeenCalledTimes(2);
});

// 연결이 없으면 조회는 시작하지 않은 채 멈추고, 연결이 돌아오면 이어진다
test("연결이 없으면 당겨도 동그라미가 멈추고, 돌아오면 받는 동안 돈다", async () => {
  let respond!: (name: string) => void;
  const queryFn = jest.fn(() => new Promise<string>((resolve) => (respond = resolve)));
  function Ranking() {
    const { refetch } = useQuery({ queryKey: queryKeys.ranking.all, queryFn, initialData: "어제", staleTime: Infinity });
    return <ScreenList menu="rankings" {...rows} onRefresh={refetch} />;
  }
  await renderScreen(<Ranking />);
  await act(async () => onlineManager.setOnline(false));
  for (let i = 0; i < 2; i += 1) {
    await act(async () => pull().onRefresh());
    expect(pull().refreshing).toBe(false);
  }
  expect(queryFn).not.toHaveBeenCalled();

  await act(async () => onlineManager.setOnline(true));
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(pull().refreshing).toBe(true);
  await act(async () => respond("오늘"));
  expect(pull().refreshing).toBe(false);
});

test("당겨서 다시 받을 것이 없으면 당겨지지 않는다", async () => {
  await renderScreen(SCREENS.ScreenList);
  expect(screen.getByTestId("scroll").props.refreshControl).toBeUndefined();
});

test("줄 높이를 주면 그리지 않은 줄의 자리도 안다", async () => {
  await renderScreen(<ScreenList menu="rankings" {...rows} rowHeight={52} />);
  expect(screen.getByTestId("scroll").props.getItemLayout(rows.data, 2)).toEqual({ index: 2, length: 52, offset: 104 });
  await renderScreen(SCREENS.ScreenList);
  expect(screen.getByTestId("scroll").props.getItemLayout).toBeUndefined();
});

// 화면보다 적게 그리면 덩어리로 찬 화면이 값이 온 순간 잠깐 줄어든다
test.each([
  ["줄 높이를 모르면 가장 낮은 줄 48 로 센다", undefined, 20],
  ["줄 높이를 알면 그것으로 센다", 52, 18],
])("첫 그림의 줄이 화면을 채우고 그 아래는 그리지 않는다: %s", async (_name, rowHeight, count) => {
  // 화면의 높이는 915 다
  await renderScreen(<ScreenList menu="rankings" {...rows} data={Array.from({ length: 100 }, (_, i) => i + 1)} rowHeight={rowHeight} />);
  expect(screen.getAllByText(/위$/)).toHaveLength(count);
});

test("끝에 둔 것은 줄 뒤에 오고, 그 아래에 32 와 제스처 막대 자리를 비운다", async () => {
  await renderScreen(<ScreenList menu="rankings" {...rows} foot={<Text type="body-compact">더 보기</Text>} />);
  const texts = screen.getAllByText(/위$|더 보기/).map(({ children }) => children.join(""));
  expect(texts).toEqual(["1위", "2위", "3위", "더 보기"]);
  expect(StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).paddingBottom).toBe(32 + 24);
});

test("당기기를 시작하고 끝내도 줄을 다시 그리지 않고, `renderItem` 이 바뀌면 다시 그린다", async () => {
  let end!: () => void;
  const onRefresh = () => new Promise<void>((resolve) => (end = resolve));
  const drawn = jest.fn();
  function Ranking() {
    const [unit, setUnit] = useState("위");
    const renderItem = useCallback(
      ({ item }: { item: number }) => {
        drawn();
        return <Text type="body-compact">{`${item}${unit}`}</Text>;
      },
      [unit],
    );
    return <ScreenList menu="rankings" {...rows} renderItem={renderItem} onRefresh={onRefresh} head={<Button variant="text" onPress={() => setUnit("등")}>단위</Button>} />;
  }
  await renderScreen(<Ranking />);
  drawn.mockClear();
  await act(async () => pull().onRefresh());
  expect(pull().refreshing).toBe(true);
  await act(async () => end());
  expect(pull().refreshing).toBe(false);
  expect(drawn).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "단위" }));
  expect(screen.getAllByText(/등$/)).toHaveLength(3);
});

describe("keepAt", () => {
  type Kept = { keepAt?: number | null; data?: number[]; covered?: boolean };
  let change: (next: Kept) => Promise<void>;
  /** 붙잡을 자리와 줄의 수, 다른 화면에 덮였는지를 바꿀 수 있는 화면. */
  function Brawlers() {
    const [{ keepAt = null, data = rows.data, covered = false }, set] = useState<Kept>({});
    useEffect(() => void (change = (next) => act(async () => set(next))), []);
    return <Activity mode={covered ? "hidden" : "visible"}><ScreenList menu={null} {...rows} head={head} data={data} keepAt={keepAt} /></Activity>;
  }
  let toOffset: jest.SpiedFunction<FlatList["scrollToOffset"]>;
  const pushes = () => toOffset.mock.calls.map(([to]) => to);
  const minHeight = () => StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).minHeight;
  /** 최소 높이가 화면에 선 다음 그림까지 보낸다. */
  const nextFrame = () => act(async () => jest.advanceTimersByTime(20));
  const showKeyboard = () => act(async () => DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 300 } }));

  beforeEach(async () => {
    toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await renderScreen(<Brawlers />);
  });

  test("`keepAt` 을 주면 그 자리로 밀고 내용이 짧아져도 거기 머물며, 빼면 최소 높이가 없다", async () => {
    await nextFrame();
    expect([pushes(), minHeight()]).toEqual([[], undefined]);
    await change({ keepAt: 300 });
    // 최소 높이가 서기 전에 밀면 짧은 내용이 그만큼 가지 못한다
    expect(pushes()).toEqual([]);
    await nextFrame();
    // 헤더의 자리 48 을 더한 348 이 상태 줄 띠 아래 12 에 온다
    expect(pushes()).toEqual([{ offset: 336, animated: false }]);
    // 화면 915 에서 상태 줄 40 을 뺀 만큼 보인다
    expect(minHeight()).toBe(348 + 875);
    await change({ keepAt: 300, data: [] });
    await nextFrame();
    expect(minHeight()).toBe(348 + 875);
    await change({ keepAt: null, data: [] });
    await nextFrame();
    expect([pushes().length, minHeight()]).toEqual([1, undefined]);
    // 놓았다가 다시 붙잡으면 또 민다
    await change({ keepAt: 300 });
    await nextFrame();
    expect(pushes()).toHaveLength(2);
  });

  test("붙잡은 채 자리가 바뀌거나 다른 화면에 다녀와도 다시 밀지 않는다", async () => {
    await change({ keepAt: 300 });
    await nextFrame();
    await change({ keepAt: 320 });
    await nextFrame();
    expect(minHeight()).toBe(368 + 875);
    await change({ keepAt: 320, covered: true });
    await nextFrame();
    await change({ keepAt: 320 });
    await nextFrame();
    expect(pushes()).toHaveLength(1);
  });

  // 적은 글이 남아 있으면 놓지 않은 채 다른 줄을 보다가 다시 눌러 적는다
  test("붙잡은 동안 키보드가 뜨면 다시 밀고, 키보드의 높이는 최소 높이에 넣지 않으며, 놓은 뒤에는 밀지 않는다", async () => {
    await change({ keepAt: 300 });
    await nextFrame();
    await showKeyboard();
    expect(pushes()).toEqual([{ offset: 336, animated: false }, { offset: 336, animated: false }]);
    expect(minHeight()).toBe(348 + 875);
    await change({ keepAt: null });
    await showKeyboard();
    expect(pushes()).toHaveLength(2);
  });

  test("글자를 키워 자리가 소수여도 바로 윗줄이 띠 아래에 비치지 않는다", async () => {
    await change({ keepAt: 300.4 });
    await nextFrame();
    expect(pushes()).toEqual([{ offset: 337, animated: false }]);
  });

  // 조금만 내리거나 위로 밀면 헤더가 나와 있어 그 자리를 덮는다
  test("어디서 밀어도 헤더가 숨어 그 자리를 덮지 않는다", async () => {
    await scrollTo(400);
    await scrollTo(310);
    expect(headerShift()).toBe(0);
    await change({ keepAt: 300 });
    await nextFrame();
    await scrollTo(336);
    expect(headerShift()).toBe(-48);
    await scrollTo(320);
    expect(headerShift()).toBe(0);
  });
});
