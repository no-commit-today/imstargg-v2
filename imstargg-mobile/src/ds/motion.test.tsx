import { act, render, renderHook, screen } from "@testing-library/react-native";
import * as React from "react";
import * as Native from "react-native";
import { PressScale, Reveal, Spin, Turn, useDelayed } from "./motion";
import { Text } from "./Text";
import { motion } from "./tokens";

const { AccessibilityInfo } = Native;

// motion 은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "reduceMotionChanged")!;
const reduceMotion = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const inside = <Text type="body-compact">콜트</Text>;
/** 지금 그려진 모습. 움직이는 값은 style 에 처음 값만 남는다. */
const shown = () => screen.getByText("콜트").parent!.props.jestAnimatedStyle.value;

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await reduceMotion(false);
  jest.useRealTimers();
});

describe("누르면 줄어든다", () => {
  const scaled = (pressed: boolean) => <PressScale pressed={pressed}>{inside}</PressScale>;

  test("누르는 동안 0.97 이고 떼면 돌아온다", async () => {
    await render(scaled(false));
    await screen.rerender(scaled(true));
    await wait(motion.press / 2);
    const [{ scale }] = shown().transform;
    expect(scale).toBeLessThan(1);
    expect(scale).toBeGreaterThan(0.97);
    await wait(motion.press);
    expect(shown().transform).toEqual([{ scale: 0.97 }]);
    await screen.rerender(scaled(false));
    await wait(motion.press * 2);
    expect(shown().transform).toEqual([{ scale: 1 }]);
  });

  test("움직임 줄이기면 줄어들지 않는다. 켜 둔 채 바꿔도 따른다", async () => {
    await reduceMotion(true);
    await render(scaled(false));
    await screen.rerender(scaled(true));
    await wait(motion.press * 2);
    expect(shown().transform).toEqual([{ scale: 1 }]);
    await reduceMotion(false);
    await wait(motion.press * 2);
    expect(shown().transform).toEqual([{ scale: 0.97 }]);
  });
});

test("앱을 켤 때 이미 켜져 있던 움직임 줄이기를 따른다", async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
  let fresh!: typeof import("./motion");
  jest.isolateModules(() => {
    // React 와 기기는 그대로 쓰고 motion 만 다시 읽는다
    jest.doMock("react", () => React);
    jest.doMock("react-native", () => Native);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fresh = require("./motion");
  });
  const { result } = await renderHook(fresh.useStill);
  expect(result.current).toBe(true);
});

describe("꺾쇠는 반 바퀴 돈다", () => {
  const turned = (on: boolean) => <Turn on={on}>{inside}</Turn>;

  test("150ms 에 걸쳐 돌고, 처음부터 열려 있으면 돈 채로 시작한다", async () => {
    await render(turned(false));
    await screen.rerender(turned(true));
    await wait(motion.state / 2);
    const [{ rotate }] = shown().transform;
    expect(parseFloat(rotate)).toBeGreaterThan(0);
    expect(parseFloat(rotate)).toBeLessThan(180);
    await wait(motion.state);
    expect(shown().transform).toEqual([{ rotate: "180deg" }]);
    await screen.unmount();
    await render(turned(true));
    expect(shown().transform).toEqual([{ rotate: "180deg" }]);
  });

  test("움직임 줄이기면 바로 바뀐다", async () => {
    await reduceMotion(true);
    await render(turned(false));
    await screen.rerender(turned(true));
    await wait(1);
    expect(shown().transform).toEqual([{ rotate: "180deg" }]);
  });
});

test("진행 아이콘은 1초에 한 바퀴를 쉬지 않고 돌고, 움직임 줄이기면 멈춘다", async () => {
  await render(<Spin>{inside}</Spin>);
  const angle = () => parseFloat(shown().transform[0].rotate);
  await wait(250);
  expect(angle()).toBeGreaterThan(80);
  expect(angle()).toBeLessThan(100);
  await wait(5000);
  expect(angle()).toBeGreaterThan(80);
  expect(angle()).toBeLessThan(100);
  await reduceMotion(true);
  await wait(250);
  expect(angle()).toBe(0);
});

describe("펼친 내용", () => {
  test("위로 4 떨어진 자리에서 180ms 에 걸쳐 내려오며 나타난다", async () => {
    await render(<Reveal>{inside}</Reveal>);
    expect(screen.getByText("콜트")).toBeOnTheScreen();
    expect(shown()).toEqual({ opacity: 0, transform: [{ translateY: -4 }] });
    await wait(motion.reveal - 1);
    expect(shown().opacity).toBeLessThan(1);
    await wait(1);
    expect(shown()).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
  });

  test("움직임 줄이기면 바로 제자리다", async () => {
    await reduceMotion(true);
    await render(<Reveal>{inside}</Reveal>);
    expect(shown()).toEqual({ opacity: 1, transform: [{ translateY: 0 }] });
  });
});

test("기다림은 정한 시간이 지나야 참이고, 끝나면 그 그리기부터 거짓이다", async () => {
  const drawn: [on: boolean, delayed: boolean][] = [];
  const { rerender } = await renderHook(({ on }: { on: boolean }) => void drawn.push([on, useDelayed(on, 150)]), { initialProps: { on: true } });
  await wait(149);
  expect(drawn.at(-1)).toEqual([true, false]);
  await wait(1);
  expect(drawn.at(-1)).toEqual([true, true]);
  await rerender({ on: false });
  expect(drawn).not.toContainEqual([false, true]);
  // 다시 기다리면 처음부터 센다
  await rerender({ on: true });
  expect(drawn.at(-1)).toEqual([true, false]);
  await wait(150);
  expect(drawn.at(-1)).toEqual([true, true]);
});
