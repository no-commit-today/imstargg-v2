import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { createRef } from "react";
import { processColor, type HostInstance } from "react-native";
import { Button, IconButton } from "./Button";
import { Surface } from "./Surface";
import { colors, motion, surfaceColors } from "./tokens";

const icons = () => screen.container.queryAll((node) => node.type === "RNSVGSvgView");
/** 아이콘을 담은 칸. 보이는 면이고, 진행 중이면 그 안에서 도는 칸이다. */
const iconBox = () => icons()[0]!.parent!;
/** 버튼의 보이는 면. 누르는 칸 안에 있어 줄어들어도 닿는 범위는 그대로다. */
const face = (name: string) => screen.getByText(name).parent!;
const hold = (name: string) => fireEvent(screen.getByRole("button", { name }), "responderGrant", { persist: () => undefined, nativeEvent: {} });

test("누르면 부르고 보이는 글자가 이름이다", async () => {
  const onPress = jest.fn();
  await render(<Button variant="primary" onPress={onPress}>전적 갱신</Button>);
  await userEvent.press(screen.getByRole("button", { name: "전적 갱신" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("`label` 을 주면 그 이름으로 읽히고 보이는 글자는 그대로다", async () => {
  await render(<Button variant="primary" label="#2PQ9L8YV 플레이어 불러오기" onPress={jest.fn()}>불러오기</Button>);
  expect(screen.getByRole("button", { name: "#2PQ9L8YV 플레이어 불러오기" })).toBeOnTheScreen();
  expect(screen.getByText("불러오기")).toBeOnTheScreen();
});

test("이동하는 버튼은 링크로 읽힌다", async () => {
  await render(<Button variant="secondary" role="link" onPress={jest.fn()}>홈으로</Button>);
  expect(screen.getByRole("link", { name: "홈으로" })).toBeOnTheScreen();
});

test("`busy` 면 눌러도 부르지 않고 진행 중으로 읽힌다. 채움은 그대로다", async () => {
  const onPress = jest.fn();
  await render(<Button variant="primary" icon="refresh-cw" busy onPress={onPress}>갱신 중…</Button>);
  const button = screen.getByRole("button", { name: "갱신 중…" });
  await userEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
  expect(button).toBeBusy();
  expect(button).toBeDisabled();
  expect(face("갱신 중…")).toHaveStyle({ backgroundColor: colors.ink });
});

// 안드로이드는 진행 중이면 안의 글자를 읽지 않는다. 시험의 이름 계산은 글자까지 읽어 드러나지 않으므로 넘긴 값을 본다
test("진행 중에도 이름이 함께 넘어간다", async () => {
  await render(<Button variant="primary" icon="refresh-cw" busy onPress={jest.fn()}>갱신 중…</Button>);
  expect(screen.getByRole("button")).toHaveProp("accessibilityLabel", "갱신 중…");
});

test("아이콘이 없는 버튼의 대기 표시는 150ms 전에 보이지 않는다", async () => {
  jest.useFakeTimers();
  await render(<Button variant="secondary" busy onPress={jest.fn()}>더 보기</Button>);
  await act(async () => jest.advanceTimersByTime(149));
  expect(icons()).toHaveLength(0);
  await act(async () => jest.advanceTimersByTime(1));
  expect(icons()).toHaveLength(1);
  jest.useRealTimers();
});

test("아이콘이 있는 버튼은 진행 중에도 그 아이콘 하나만 둔다", async () => {
  await render(<Button variant="primary" icon="refresh-cw" busy onPress={jest.fn()}>갱신 중…</Button>);
  expect(icons()).toHaveLength(1);
});

test("비활성이면 부르지 않고 회색이다", async () => {
  const onPress = jest.fn();
  await render(<Button variant="primary" disabled onPress={onPress}>더 보기</Button>);
  const button = screen.getByRole("button", { name: "더 보기" });
  await userEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
  expect(button).toBeDisabled();
  expect(button).not.toBeBusy();
  expect(face("더 보기")).toHaveStyle({ backgroundColor: colors["surface-hover"] });
  expect(screen.getByText("더 보기")).toHaveStyle({ color: colors["ink-3"] });
});

test("보조 버튼의 채움은 놓인 면을 따른다", async () => {
  const button = <Button variant="secondary" onPress={jest.fn()}>더 보기</Button>;
  await render(button);
  expect(face("더 보기")).toHaveStyle({ backgroundColor: surfaceColors.canvas["control-bg"] });
  await screen.rerender(<Surface name="card">{button}</Surface>);
  expect(face("더 보기")).toHaveStyle({ backgroundColor: surfaceColors.card["control-bg"] });
});

test.each([
  ["primary", colors["ink-2"], colors["on-ink"]],
  ["secondary", colors["fill-hover"], colors.ink],
  ["text", colors["surface-hover"], colors.ink],
] as const)("누르는 동안의 바탕과 글자: %s", async (variant, backgroundColor, color) => {
  await render(<Button variant={variant} onPress={jest.fn()}>더 보기</Button>);
  await hold("더 보기");
  expect(face("더 보기")).toHaveStyle({ backgroundColor });
  expect(screen.getByText("더 보기")).toHaveStyle({ color });
});

test("그림뿐인 버튼은 이름으로 찾아 누른다", async () => {
  const onPress = jest.fn();
  await render(<IconButton icon="x" label="닫기" onPress={onPress} />);
  await userEvent.press(screen.getByRole("button", { name: "닫기" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("그림뿐인 버튼은 누르는 동안 바탕이 깔리고 그림이 진해진다", async () => {
  await render(<IconButton icon="x" label="닫기" onPress={jest.fn()} />);
  const strokes = () => screen.container.queryAll((node) => node.type === "RNSVGPath").map((path) => path.props.stroke);
  const before = strokes();
  await hold("닫기");
  expect(iconBox()).toHaveStyle({ backgroundColor: colors["surface-hover"] });
  expect(strokes()).not.toEqual(before);
});

test("그림뿐인 버튼도 이동하면 링크로 읽히고, 색을 정할 수 있다", async () => {
  await render(<IconButton icon="search" label="통합 검색" role="link" color="ink" onPress={jest.fn()} />);
  expect(screen.getByRole("link", { name: "통합 검색" })).toBeOnTheScreen();
  expect(screen.container.queryAll((node) => node.type === "RNSVGPath")[0]!.props.stroke.payload).toBe(processColor(colors.ink));
});

test("`down` 은 놓인 면의 하락 색이다", async () => {
  await render(
    <Surface name="profile">
      <IconButton icon="circle-alert" iconSize={16} label="태그 #2YQ8L0CC 복사" color="down" onPress={jest.fn()} />
    </Surface>,
  );
  expect(screen.container.queryAll((node) => node.type === "RNSVGPath")[0]!.props.stroke.payload).toBe(processColor(surfaceColors.profile.down));
});

test("`filled` 면 그림의 안이 채워진다", async () => {
  const fills = () => screen.container.queryAll((node) => node.type === "RNSVGPath").map(({ props }) => props.fill?.payload);
  await render(<IconButton icon="arrow-down-wide-narrow" label="정렬 방향, 내림차순" color="ink" onPress={jest.fn()} />);
  expect(fills()).toEqual([undefined]);
  await screen.rerender(<IconButton icon="arrow-down-wide-narrow" label="정렬 방향, 내림차순" color="ink" filled onPress={jest.fn()} />);
  expect(fills()).toEqual([processColor(colors.ink)]);
});

// 창을 닫으면 이 ref 로 읽기 초점이 돌아온다
test("`ref` 는 누르는 칸에 닿는다", async () => {
  const text = createRef<HostInstance>();
  const icon = createRef<HostInstance>();
  await render(
    <>
      <Button ref={text} variant="text" onPress={jest.fn()}>전체 보기</Button>
      <IconButton ref={icon} icon="x" label="닫기" onPress={jest.fn()} />
    </>,
  );
  expect(text.current).toHaveProperty("props.role", "button");
  expect(icon.current).toHaveProperty("props.accessibilityLabel", "닫기");
});

describe("움직임", () => {
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test.each([
    ["Button", "전적 갱신", <Button key="button" variant="primary" icon="refresh-cw" onPress={jest.fn()}>전적 갱신</Button>],
    ["IconButton", "닫기", <IconButton key="icon-button" icon="x" label="닫기" onPress={jest.fn()} />],
  ])("누르고 있으면 보이는 면이 0.97 로 줄어든다: %s", async (_part, name, button) => {
    await render(button);
    await hold(name);
    await wait(motion.press);
    expect(iconBox().props.jestAnimatedStyle.value.transform).toEqual([{ scale: 0.97 }]);
  });

  test("`busy` 면 진행 아이콘이 돈다", async () => {
    await render(<Button variant="primary" icon="refresh-cw" busy onPress={jest.fn()}>갱신 중…</Button>);
    await wait(250);
    const [{ rotate }] = iconBox().props.jestAnimatedStyle.value.transform;
    expect(parseFloat(rotate)).toBeGreaterThan(80);
    expect(parseFloat(rotate)).toBeLessThan(100);
  });
});
