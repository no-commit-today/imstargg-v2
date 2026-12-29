import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions, StyleSheet, type PressableProps } from "react-native";
import { FontScaleProvider } from "./fontScale";
import { Tabs } from "./Tabs";
import { colors, textStyles } from "./tokens";

const ITEMS = [
  { key: "battles", label: "배틀" },
  { key: "brawlers", label: "브롤러", count: "107/108" },
] as const;

test("탭의 덧붙임이 이름에 읽힌다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByRole("tab", { name: "브롤러 107/108" })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "배틀" })).toBeOnTheScreen();
});

test.each([1, 1.3])("개수를 기다리는 동안 이름만 읽히고, 값이 와도 높이가 같다: 글자 %s배", async (fontScale) => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale } });
  const tabs = (count: string | null) => (
    <Tabs label="플레이어 보기" items={[ITEMS[0], { ...ITEMS[1], count }]} current="battles" onPress={jest.fn()} />
  );
  const shapes = () => screen.getAllByRole("tab").map(({ props }) => StyleSheet.flatten(props.style));
  const countHeight = textStyles.caption.lineHeight * fontScale;
  await render(tabs(null), { wrapper: FontScaleProvider });
  expect(screen.getByRole("tab", { name: "브롤러" })).toBeOnTheScreen();
  const [block] = screen.container.queryAll(({ props }) => props["aria-hidden"] === true);
  const { width, height } = StyleSheet.flatten(block!.props.style);
  expect(width).toBe(44);
  expect(height + StyleSheet.flatten(block!.parent!.props.style).paddingVertical * 2).toBeCloseTo(countHeight);
  const waiting = shapes();
  await screen.rerender(tabs("107/108"));
  expect(screen.getByText("107/108")).toHaveStyle({ lineHeight: countHeight });
  expect(shapes()).toEqual(waiting);
});

test.each([1, 1.3])("개수가 빈 글이면 자리만 남고 높이가 같다: 글자 %s배", async (fontScale) => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale } });
  const tabs = (count: string) => (
    <Tabs label="플레이어 보기" items={[ITEMS[0], { ...ITEMS[1], count }]} current="battles" onPress={jest.fn()} />
  );
  const lines = () => screen.getByRole("tab", { name: /^브롤러/ }).queryAll(({ type }) => type === "Text").map(({ props }) => StyleSheet.flatten(props.style).lineHeight);
  const shapes = () => screen.getAllByRole("tab").map(({ props }) => StyleSheet.flatten(props.style));
  await render(tabs("107/108"), { wrapper: FontScaleProvider });
  const counted = { lines: lines(), shapes: shapes() };
  await screen.rerender(tabs(""));
  expect(screen.getByRole("tab", { name: "브롤러" })).toBeOnTheScreen();
  expect(screen.container.queryAll(({ props }) => props["aria-hidden"] === true)).toEqual([]);
  expect({ lines: lines(), shapes: shapes() }).toEqual(counted);
});

test("개수를 쓰지 않는 탭은 한 줄 모양 그대로다", async () => {
  await render(<Tabs label="목차" items={[{ key: "overview", label: "개요" }, { key: "build", label: "빌드" }]} current="overview" onPress={jest.fn()} />);
  for (const { props } of screen.getAllByRole("tab")) {
    expect(StyleSheet.flatten(props.style)).toMatchObject({ justifyContent: "center", minHeight: 44 });
    expect(StyleSheet.flatten(props.style).paddingVertical).toBeUndefined();
  }
});

// 안드로이드는 바탕이 없는 View 를 만들지 않아 역할과 이름이 사라진다
test("탭의 묶음은 늘 만들어지고 이름으로 읽힌다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByLabelText("플레이어 보기")).toHaveProp("role", "tablist");
  expect(screen.getByLabelText("플레이어 보기")).toHaveProp("collapsable", false);
});

test("지금 탭만 고른 것으로 읽히고 굵고 진하다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByRole("tab", { name: "배틀" })).toBeSelected();
  expect(screen.getByRole("tab", { name: "브롤러 107/108" })).not.toBeSelected();
  expect(screen.getByText("배틀")).toHaveStyle({ color: colors.ink, fontWeight: textStyles["tab-strong"].fontWeight });
  expect(screen.getByText("브롤러")).toHaveStyle({ color: colors["ink-3"], fontWeight: textStyles.tab.fontWeight });
});

test("누르면 그 탭의 열쇠를 부른다", async () => {
  const onPress = jest.fn();
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={onPress} />);
  await userEvent.press(screen.getByRole("tab", { name: "브롤러 107/108" }));
  expect(onPress).toHaveBeenCalledWith("brawlers");
});

test("누르는 동안 글자가 진해진다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  await fireEvent(screen.getByRole("tab", { name: "브롤러 107/108" }), "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(screen.getByText("브롤러")).toHaveStyle({ color: colors.ink });
});

// 최소 크기는 파일을 읽을 때 정해지므로 기기를 바꾼 뒤 다시 읽는다
test.each([["android", { top: 2, right: 2, bottom: 4, left: 2 }], ["ios", { bottom: 0 }]] as const)("%s 에서 헤더가 위를 덮어도 누르는 높이가 남게 아래로 더 넓힌다", (os, slop) => {
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    jest.replaceProperty((require("react-native") as typeof import("react-native")).Platform, "OS", os);
    const { Tabs: Bar } = require("./Tabs") as typeof import("./Tabs");
    /* eslint-enable @typescript-eslint/no-require-imports */
    const { props } = Bar({ label: "목차", items: ITEMS, current: "battles", onPress: jest.fn() }) as ReactElement<{ children: ReactElement<PressableProps>[] }>;
    expect(props.children.map((tab) => tab.props.hitSlop)).toEqual([slop, slop]);
  });
});
