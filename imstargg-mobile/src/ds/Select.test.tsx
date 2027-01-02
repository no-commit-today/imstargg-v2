import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View, type HostInstance, type ViewProps } from "react-native";
import { renderScreen } from "../../tests/setup/render";
import { Select } from "./Select";
import { Surface } from "./Surface";
import { colors, motion, surfaceColors } from "./tokens";

const RANGES = [
  { value: "t1000", label: "트로피 1,000+", image: "/assets/icon_trophy.webp" },
  { value: "mythic", label: "신화+", image: null },
];
const BRAWLERS = Array.from({ length: 111 }, (_, i) => ({ value: `${i}`, label: `브롤러 ${i}` }));

const onValueChange = jest.fn();
const range = (props: Partial<ComponentProps<typeof Select>> = {}) => (
  <Select label="티어 구간" value="t1000" options={RANGES} onValueChange={onValueChange} {...props} />
);

const select = () => screen.getByRole("combobox");
const row = (name: string) => screen.getByRole("radio", { name });
const list = () => screen.container.queryAll(({ type }) => type === "RCTScrollView")[0]!;
const hold = (target: Parameters<typeof fireEvent>[0]) => fireEvent(target, "responderGrant", { persist: () => undefined, nativeEvent: {} });

async function open(ui = range()) {
  const view = await renderScreen(ui);
  await fireEvent.press(select());
  return view;
}

/** 폭 412 · 높이 915 인 화면의 이 자리에 셀렉트를 둔다. */
function placeAt(box: { x: number; y: number; width: number }) {
  jest.spyOn(View.prototype as unknown as HostInstance, "getBoundingClientRect").mockImplementation(function (this: { props: ViewProps }) {
    return (this.props.role === "combobox" ? { ...box, height: 44 } : { x: 0, y: 0, width: 412, height: 915 }) as DOMRect;
  });
}

test("이름은 「티어 구간, 트로피 1,000+」 로 읽힌다", async () => {
  await open();
  const trigger = screen.getByRole("combobox", { name: "티어 구간, 트로피 1,000+", includeHiddenElements: true });
  expect(trigger).toBeExpanded();
  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  expect(trigger).toBeCollapsed();
});

describe("짧은 글", () => {
  const ROLES = [
    { value: "all", label: "전체 역할", closedLabel: "역할" },
    { value: "tank", label: "탱커" },
  ];
  /** 닫힌 셀렉트에 보이는 글. */
  const shown = () => select().queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));

  test("닫히면 짧은 글이 보이고, 이름과 목록은 온전한 글이다", async () => {
    await renderScreen(range({ label: "역할", value: "all", options: ROLES }));
    expect(select()).toHaveAccessibleName("역할, 전체 역할");
    expect(shown()).toEqual(["역할"]);
    await fireEvent.press(select());
    expect(row("전체 역할")).toBeChecked();
    expect(row("전체 역할")).toHaveTextContent("전체 역할");
  });

  test("짧은 글이 없는 것을 고르면 그 글이 보인다", async () => {
    await renderScreen(range({ label: "역할", value: "tank", options: ROLES }));
    expect(select()).toHaveAccessibleName("역할, 탱커");
    expect(shown()).toEqual(["탱커"]);
  });
});

test("누르면 목록이 뜨고 고른 줄만 켜져 있다", async () => {
  await open();
  expect(row("트로피 1,000+")).toBeChecked();
  expect(row("신화+")).not.toBeChecked();
  expect(screen.getByText("트로피 1,000+")).toHaveStyle({ fontWeight: 600 });
  expect(screen.getByText("신화+")).toHaveStyle({ fontWeight: 400 });
});

// 안드로이드의 읽기 도구는 역할이 적힌 스크롤 뷰를 저절로 밀지 못한다
test("묶음의 역할은 바깥에 있고 스크롤되는 목록에는 역할이 없다", async () => {
  await open();
  expect(list().props.role).toBeUndefined();
  expect(list().props.accessibilityRole).toBeUndefined();
  expect(list().parent).toHaveProp("role", "radiogroup");
  expect(list().parent).toHaveProp("collapsable", false);
});

test("고르면 부르고 닫힌다, 같은 값은 부르지 않고 닫힌다", async () => {
  await open();
  await fireEvent.press(row("신화+"));
  expect(onValueChange.mock.calls).toEqual([["mythic"]]);
  expect(screen.queryByRole("radio")).toBeNull();
  await fireEvent.press(select());
  await fireEvent.press(row("트로피 1,000+"));
  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("radio")).toBeNull();
});

test("고를 것에 없는 값이면 이름만 읽히고 맨 위에서 열린다", async () => {
  await open(range({ value: "legendary" }));
  expect(screen.getByRole("combobox", { name: "티어 구간", includeHiddenElements: true })).toBeOnTheScreen();
  for (const { label } of RANGES) expect(row(label)).not.toBeChecked();
});

describe("읽기 초점", () => {
  const focused = () =>
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target]) => {
      const { props } = target as unknown as { props: ViewProps };
      return [props.role, props.accessibilityLabel, props.accessibilityState?.checked].filter((part) => part !== undefined).join(" ");
    });

  test("열면 고른 줄로, 닫으면 셀렉트로 읽기 초점을 보낸다", async () => {
    await open();
    await waitFor(() => expect(focused()).toEqual(["radio true"]));
    await fireEvent.press(row("신화+"));
    await waitFor(() => expect(focused()).toEqual(["radio true", "combobox 티어 구간, 트로피 1,000+"]));
  });

  // 떼어 놓은 뷰에 보낸 초점은 사라진다. 고른 줄은 목록이 그 자리로 밀리기 전까지 화면 밖이다
  test("안드로이드가 화면 밖의 줄을 떼어 놓지 않게 한다", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await open(range({ label: "브롤러", value: "60", options: BRAWLERS }));
    expect(list()).toHaveProp("removeClippedSubviews", false);
  });
});

test("긴 목록은 일곱 줄 반의 높이이고 고른 줄이 가운데쯤 오게 열린다", async () => {
  placeAt({ x: 16, y: 104, width: 152 });
  await open(range({ label: "브롤러", value: "60", options: BRAWLERS }));
  // 창의 높이 336 에서 테두리 둘을 뺀다
  expect(list()).toHaveStyle({ height: 334, minWidth: 198 });
  expect(screen.getAllByRole("radio")[0]).toHaveTextContent("브롤러 57");
  expect(row("브롤러 60")).toBeChecked();
  // 목록은 이 셈만 믿고 밀린다. 줄의 진짜 높이와 다르면 고른 줄이 보이지 않는다
  expect(row("브롤러 60")).toHaveStyle({ height: 44 });
  expect(list().props.getItemLayout(null, 57)).toEqual({ index: 57, length: 44, offset: 6 + 44 * 57 });
});

test("목록은 200 보다 좁지 않다. 오른쪽에 들지 않으면 오른쪽 끝을 맞추고, 아래에 들지 않으면 위로 뜬다", async () => {
  placeAt({ x: 249, y: 700, width: 131 });
  await open(range({ label: "브롤러", value: "0", options: BRAWLERS }));
  expect(screen.getByTestId("float").parent).toHaveStyle({ flexDirection: "row-reverse", bottom: 219 });
  expect(list()).toHaveStyle({ height: 334, minWidth: 198 });
});

test("셀렉트가 200 보다 넓으면 목록도 그만큼 넓다", async () => {
  placeAt({ x: 16, y: 104, width: 240 });
  await open();
  expect(list()).toHaveStyle({ minWidth: 238 });
});

test("자리가 모자라면 목록이 줄지만 고른 줄은 보인다", async () => {
  await open(range({ label: "브롤러", value: "60", options: BRAWLERS }));
  expect(list()).toHaveStyle({ height: 70 });
  expect(screen.getAllByRole("radio")[0]).toHaveTextContent("브롤러 60");
});

test("목록의 `keyboardShouldPersistTaps` 가 `handled` 다", async () => {
  await open();
  expect(list()).toHaveProp("keyboardShouldPersistTaps", "handled");
});

test("그림은 값과 줄에 보이고 읽지 않는다. 그림이 없는 줄은 빈칸을 두지 않는다", async () => {
  await open();
  const pictures = (inside: typeof screen.container) => inside.queryAll(({ type }) => String(type).includes("ExpoImage"));
  expect(pictures(screen.getByRole("combobox", { includeHiddenElements: true }))).toHaveLength(1);
  expect(pictures(row("트로피 1,000+"))).toHaveLength(1);
  expect(row("신화+").children).toHaveLength(2);
  expect(screen.queryByRole("img")).toBeNull();
});

test("어두운 머리에서 연 목록은 밝은 면의 색이고, 셀렉트는 머리의 색이다", async () => {
  await open(<Surface name="profile">{range()}</Surface>);
  expect(screen.getByText("신화+")).toHaveStyle({ color: colors.ink });
  await hold(row("신화+"));
  expect(row("신화+")).toHaveStyle({ backgroundColor: colors["fill-hover"] });
  const shown = screen.getAllByText("트로피 1,000+", { includeHiddenElements: true })[0]!;
  expect(shown).toHaveStyle({ color: surfaceColors.profile.ink });
  expect(shown.parent).toHaveStyle({ backgroundColor: surfaceColors.profile["control-bg"] });
});

// 카드 머리는 보이는 높이 36 에 맞춰 48 이다. 검색 칸 옆의 셀렉트는 44 를 다 차지한다
test.each([["bar", 36], ["field", 44]] as const)("%s 는 줄에서 %i 의 높이를 차지한다", async (size, height) => {
  await renderScreen(range({ size }));
  const { height: touch, marginVertical = 0 } = StyleSheet.flatten(select().props.style) as { height: number; marginVertical?: number };
  expect(touch).toBe(44);
  expect(touch + marginVertical * 2).toBe(height);
});

test("누르는 동안 바탕이 진해지고 0.97 로 줄어든다", async () => {
  jest.useFakeTimers();
  await renderScreen(range());
  const face = () => screen.getByText("트로피 1,000+").parent!;
  expect(face()).toHaveStyle({ backgroundColor: surfaceColors.canvas["control-bg"] });
  await hold(select());
  await act(async () => jest.advanceTimersByTime(motion.press));
  expect(face()).toHaveStyle({ backgroundColor: colors["fill-hover"] });
  expect(face().props.jestAnimatedStyle.value.transform).toEqual([{ scale: 0.97 }]);
  jest.useRealTimers();
});

test("열리면 꺾쇠가 반 바퀴 돌고 닫히면 돌아온다", async () => {
  jest.useFakeTimers();
  await renderScreen(range());
  const trigger = select();
  const chevron = () => trigger.queryAll(({ props }) => props.jestAnimatedStyle).at(-1)!.props.jestAnimatedStyle.value;
  for (const [press, rotate] of [[() => trigger, "180deg"], [() => row("트로피 1,000+"), "0deg"]] as const) {
    await fireEvent.press(press());
    await act(async () => jest.advanceTimersByTime(motion.state * 2));
    expect(chevron().transform).toEqual([{ rotate }]);
  }
  jest.useRealTimers();
});

// 웹의 글자는 적지 않아도 줄어들어 브라우저의 넘침 검사로는 보이지 않는다
test("값과 줄의 글이 길면 끝을 … 로 줄인다", async () => {
  await open();
  expect(StyleSheet.flatten(screen.getByRole("combobox", { includeHiddenElements: true }).props.style)).toMatchObject({ maxWidth: "100%" });
  for (const text of screen.getAllByText("트로피 1,000+", { includeHiddenElements: true })) {
    expect(text).toHaveStyle({ flexShrink: 1 });
    expect(text).toHaveProp("numberOfLines", 1);
  }
});
