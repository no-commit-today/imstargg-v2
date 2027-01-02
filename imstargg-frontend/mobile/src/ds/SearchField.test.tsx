import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { createRef, useState, type ComponentProps } from "react";
import { Dimensions, Platform, StyleSheet, type HostInstance } from "react-native";
import { FontScaleProvider } from "./fontScale";
import { SearchField } from "./SearchField";
import { Surface } from "./Surface";
import { colors, surfaceColors } from "./tokens";

const base = { label: "통합 검색", placeholder: "#태그 또는 이름", value: "", onValueChange: jest.fn() };
const input = () => screen.getByRole("searchbox", { name: "통합 검색" });
const clearButton = () => screen.queryByRole("button", { name: "지우기" });

/** 화면처럼 적은 글을 되돌려 주는 칸. */
function Typing({ start = "", ...props }: { start?: string } & Partial<ComponentProps<typeof SearchField>>) {
  const [value, setValue] = useState(start);
  return <SearchField {...base} {...props} value={value} onValueChange={setValue} />;
}

test("적은 글을 알리고 값이 있을 때만 지우기 버튼이 선다", async () => {
  await render(<Typing />);
  expect(input().props.placeholder).toBe("#태그 또는 이름");
  expect(clearButton()).toBeNull();
  await userEvent.type(input(), "콜트");
  expect(input()).toHaveDisplayValue("콜트");
  expect(clearButton()).toBeOnTheScreen();
});

test("지우면 빈 값이 되고 초점이 남는다", async () => {
  const field = createRef<HostInstance>();
  await render(<Typing start="콜트" ref={field} />);
  const focus = jest.mocked(field.current!.focus).mockClear();
  await userEvent.press(clearButton()!);
  expect(input()).toHaveDisplayValue("");
  expect(clearButton()).toBeNull();
  expect(focus).toHaveBeenCalledTimes(1);
});

test("`clearable` 이 아니면 값이 있어도 지우기 버튼이 없다", async () => {
  await render(<Typing start="#2PQ9L8YV" clearable={false} />);
  expect(clearButton()).toBeNull();
});

test("엔터로 보낸다", async () => {
  const onSubmit = jest.fn();
  await render(<Typing onSubmit={onSubmit} />);
  await userEvent.type(input(), "콜트", { submitEditing: true });
  expect(onSubmit.mock.calls).toEqual([["콜트"]]);
});

test("보낼 곳이 없으면 엔터가 아무 일도 하지 않는다", async () => {
  await render(<Typing start="콜트" />);
  await fireEvent(input(), "submitEditing", { nativeEvent: { text: "콜트" } });
  expect(input()).toHaveDisplayValue("콜트");
});

test("`autoFocus` 를 준 칸만 스스로 초점을 받는다", async () => {
  await render(<><SearchField {...base} autoFocus /><SearchField {...base} label="플레이어 태그" /></>);
  expect(input()).toHaveProp("autoFocus", true);
  expect(screen.getByRole("searchbox", { name: "플레이어 태그" }).props.autoFocus).toBeFalsy();
});

test("글자 배율이 1.3 에서 멈춘다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 2 } });
  await render(<Typing />, { wrapper: FontScaleProvider });
  expect(input().props.allowFontScaling).toBe(false);
  expect(input()).toHaveStyle({ fontSize: 16 * 1.3, lineHeight: 20 * 1.3 });
});

test("이름과 태그를 적는 칸이라 기기가 글을 고치거나 채우지 않고, 자판에는 검색이 뜬다", async () => {
  await render(<Typing />);
  expect(input().props).toMatchObject({ autoCorrect: false, autoCapitalize: "none", autoComplete: "off", enterKeyHint: "search" });
});

test("놓인 면의 채움을 쓴다", async () => {
  const boxColor = () => StyleSheet.flatten(input().parent!.props.style).backgroundColor;
  await render(<SearchField {...base} />);
  expect(boxColor()).toBe(surfaceColors.canvas["control-bg"]);
  await screen.rerender(<Surface name="float"><SearchField {...base} /></Surface>);
  expect(boxColor()).toBe(surfaceColors.float["control-bg"]);
});

test("돋보기를 눌러도 뒤의 칸이 눌린다", async () => {
  await render(<SearchField {...base} />);
  const icon = screen.container.queryAll((node) => node.type === "RNSVGSvgView")[0]!;
  expect(icon.parent).toHaveStyle({ pointerEvents: "none" });
});

describe("커서의 색", () => {
  // 안드로이드의 selectionColor 는 고른 글의 바탕을 그대로 칠한다. 글자와 같은 색이면 글이 보이지 않는다
  test("안드로이드는 커서와 손잡이만 칠한다", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(<SearchField {...base} />);
    expect(input().props).toMatchObject({ cursorColor: colors.ink, selectionHandleColor: colors.ink, placeholderTextColor: colors["ink-3"] });
    expect(input().props.selectionColor).toBeUndefined();
  });

  test("iOS 는 selectionColor 로 칠한다", async () => {
    await render(<SearchField {...base} />);
    expect(input().props).toMatchObject({ selectionColor: colors.ink, placeholderTextColor: colors["ink-3"] });
  });
});
