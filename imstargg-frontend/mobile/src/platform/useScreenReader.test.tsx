import { act, render, renderHook, screen } from "@testing-library/react-native";
import * as React from "react";
import * as Native from "react-native";
import { useScreenReader } from "./useScreenReader";

const { AccessibilityInfo, Text } = Native;

// 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "screenReaderChanged")!;
const turnReader = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));

/** 이 기기에서 앱을 막 켠 것처럼 이 파일만 다시 읽는다. */
function openOn(os: "ios" | "web"): typeof import("./useScreenReader") {
  let fresh!: typeof import("./useScreenReader");
  jest.isolateModules(() => {
    // React 와 기기는 그대로 쓴다
    jest.doMock("react", () => React);
    jest.doMock("react-native", () => Native);
    /* eslint-disable @typescript-eslint/no-require-imports */
    jest.replaceProperty((require("react-native") as typeof Native).Platform, "OS", os);
    fresh = require("./useScreenReader");
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
  return fresh;
}

function Probe() {
  return <Text>{useScreenReader() ? "읽는다" : "읽지 않는다"}</Text>;
}

test("처음 값은 기기에 묻고, 켜고 끄면 보고 있는 화면이 바뀐다", async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValueOnce(true);
  const { result } = await renderHook(openOn("ios").useScreenReader);
  expect(result.current).toBe(true);

  await render(<Probe />);
  expect(screen.getByText("읽지 않는다")).toBeOnTheScreen();
  await turnReader(true);
  expect(screen.getByText("읽는다")).toBeOnTheScreen();
  await turnReader(false);
  expect(screen.getByText("읽지 않는다")).toBeOnTheScreen();
});

test("미리보기에서는 묻지 않고 꺼진 것으로 본다", async () => {
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
  const { result } = await renderHook(openOn("web").useScreenReader);
  expect(result.current).toBe(false);
  expect(AccessibilityInfo.isScreenReaderEnabled).not.toHaveBeenCalled();
});
