import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, View, type HostInstance, type ViewProps } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { Text } from "../Text";
import { Overlay } from "./Overlay";
import { useOverlayRoot } from "./OverlayRoot";

/** 누르면 제목이 있는 창을 여는 버튼. */
function Opening({ name, title, children }: { name: string; title: string; children?: ReactNode }) {
  const opener = useRef<HostInstance>(null);
  const heading = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable ref={opener} role="button" aria-label={name} onPress={() => setOpen(true)} />
      {open ? (
        <Overlay onClose={() => setOpen(false)} opener={opener} start={heading}>
          <Text ref={heading} type="title-section" role="heading">{title}</Text>
          {children}
        </Overlay>
      ) : null}
    </>
  );
}

/** 창 안의 버튼이 창을 하나 더 연다. */
const twoWindows = <Opening name="전체 보기" title="어려운 상대"><Opening name="승률 설명" title="승률" /></Opening>;

const button = (name: string) => screen.queryByRole("button", { name });
const title = (name: string) => screen.queryByRole("heading", { name });
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));

/** 안드로이드의 뒤로 가기. 나중에 등록한 것부터 부르고 받으면 멈춘다. 아무도 받지 않으면 거짓이다. */
function backButton() {
  jest.replaceProperty(Platform, "OS", "android");
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
  });
  return async () => {
    let taken = false;
    await act(async () => {
      taken = handlers.toReversed().some((handler) => handler({} as Parameters<typeof handler>[0]));
    });
    return taken;
  };
}

test("연 부품의 값이 바뀌면 창의 내용도 바뀐다", async () => {
  function Counter() {
    const opener = useRef<HostInstance>(null);
    const [count, setCount] = useState(0);
    return (
      <Overlay onClose={jest.fn()} opener={opener}>
        <Pressable role="button" aria-label={`${count}번 누름`} onPress={() => setCount(count + 1)} />
      </Overlay>
    );
  }
  await renderScreen(<Counter />);
  await press("0번 누름");
  expect(button("1번 누름")).toBeOnTheScreen();
  expect(button("0번 누름")).toBeNull();
});

test("열린 동안 뒤의 버튼은 읽히지 않는다", async () => {
  await renderScreen(twoWindows);
  await press("전체 보기");
  expect(title("어려운 상대")).toBeOnTheScreen();
  expect(button("전체 보기")).toBeNull();
  await press("닫기");
  expect(title("어려운 상대")).toBeNull();
  expect(button("전체 보기")).toBeOnTheScreen();
});

test("창 위에 창을 열면 위의 것만 읽히고, 닫으면 아래 창이 다시 읽힌다", async () => {
  await renderScreen(twoWindows);
  await press("전체 보기");
  await press("승률 설명");
  expect(title("승률")).toBeOnTheScreen();
  expect(title("어려운 상대")).toBeNull();
  await press("닫기");
  expect(title("승률")).toBeNull();
  expect(title("어려운 상대")).toBeOnTheScreen();
  expect(button("전체 보기")).toBeNull();
});

// 안드로이드는 자리만 잡는 View 를 만들지 않고, 가렸다 풀 때마다 그 아래의 네이티브 뷰를 떼었다 다시 붙인다
test("앱과 창을 감싼 View 는 늘 만들어진다", async () => {
  await renderScreen(twoWindows);
  await press("전체 보기");
  const wrappers = screen.container.queryAll(({ type, props }) => type === "View" && props["aria-hidden"] !== undefined && !props.role);
  expect(wrappers.map(({ props }) => [props["aria-hidden"], props.collapsable])).toEqual([
    [true, false],
    [false, false],
  ]);
});

test("뒤로 가기는 위의 창부터 닫고, 창이 없으면 받지 않는다", async () => {
  const back = backButton();
  await renderScreen(twoWindows);
  expect(await back()).toBe(false);
  await press("전체 보기");
  await press("승률 설명");
  expect(await back()).toBe(true);
  expect(title("승률")).toBeNull();
  expect(title("어려운 상대")).toBeOnTheScreen();
  expect(await back()).toBe(true);
  expect(title("어려운 상대")).toBeNull();
  expect(await back()).toBe(false);
});

test("iOS 의 읽기 도구로 닫으면 위의 창만 닫힌다", async () => {
  await renderScreen(twoWindows);
  await press("전체 보기");
  await press("승률 설명");
  const layers = screen.container.queryAll(({ props }) => props.onAccessibilityEscape);
  await fireEvent(layers.at(-1)!, "accessibilityEscape");
  expect(title("승률")).toBeNull();
  expect(title("어려운 상대")).toBeOnTheScreen();
});

test("이동하면 열린 창이 모두 닫힌다", async () => {
  const { goTo } = await renderScreen(twoWindows);
  await press("전체 보기");
  await press("승률 설명");
  await goTo("/brawlers");
  expect(title("승률")).toBeNull();
  expect(title("어려운 상대")).toBeNull();
  expect(button("전체 보기")).toBeOnTheScreen();
});

test("누른 자리는 뿌리의 왼쪽 위에서 잰다", async () => {
  jest.spyOn(View.prototype as unknown as HostInstance, "getBoundingClientRect").mockImplementation(function (this: { props: ViewProps }) {
    return (this.props.testID === "target" ? { x: 26, y: 130, width: 152, height: 44 } : { x: 10, y: 30, width: 412, height: 915 }) as DOMRect;
  });
  const anchors: unknown[] = [];
  function Target() {
    const { measure } = useOverlayRoot();
    const target = useRef<HostInstance>(null);
    return <View ref={target} testID="target" onLayout={() => anchors.push(measure(target.current!))} />;
  }
  await renderScreen(<Target />);
  await fireEvent(screen.getByTestId("target"), "layout");
  expect(anchors).toEqual([{ box: { x: 16, y: 100, width: 152, height: 44 }, area: { width: 412, height: 915 } }]);
});

test("창을 열 때마다 키보드를 내린다", async () => {
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await renderScreen(twoWindows);
  expect(dismiss).not.toHaveBeenCalled();
  await press("전체 보기");
  expect(dismiss).toHaveBeenCalledTimes(1);
  await press("승률 설명");
  expect(dismiss).toHaveBeenCalledTimes(2);
});

describe.each(["ios", "android"] as const)("읽기 초점: %s", (os) => {
  beforeEach(() => jest.replaceProperty(Platform, "OS", os));

  /** 읽기 초점이 간 것의 이름. */
  const focused = () =>
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => {
      const { props } = target as unknown as { props: { accessibilityLabel?: string; children?: string } };
      return `${event} ${props.accessibilityLabel ?? props.children}`;
    });

  test("열면 제목으로, 닫으면 연 버튼으로 보낸다", async () => {
    await renderScreen(twoWindows);
    await press("전체 보기");
    await waitFor(() => expect(focused()).toEqual(["focus 어려운 상대"]));
    await press("승률 설명");
    await waitFor(() => expect(focused().slice(1)).toEqual(["focus 승률"]));
    await press("닫기");
    await waitFor(() => expect(focused().slice(2)).toEqual(["focus 승률 설명"]));
    await press("닫기");
    await waitFor(() => expect(focused().slice(3)).toEqual(["focus 전체 보기"]));
  });

  // 안드로이드는 이 부름을 화면이 바뀌는 것보다 먼저 줄에 세운다. 같은 차례에 보내면 아직 없는 뷰에 닿는다
  test("바뀐 화면이 넘어간 다음 차례에 보낸다", async () => {
    jest.useFakeTimers();
    await renderScreen(twoWindows);
    for (const [name, target] of [["전체 보기", "focus 어려운 상대"], ["닫기", "focus 전체 보기"]] as const) {
      jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
      await press(name);
      expect(focused()).toEqual([]);
      await act(async () => jest.runOnlyPendingTimers());
      expect(focused()).toEqual([target]);
    }
    jest.useRealTimers();
  });

  // 연 버튼은 가려진 앞 화면에 남아 있다
  test("이동하면 아무 데도 보내지 않는다", async () => {
    jest.useFakeTimers();
    const { goTo } = await renderScreen(twoWindows);
    await press("전체 보기");
    await press("승률 설명");
    await act(async () => jest.runOnlyPendingTimers());
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await goTo("/brawlers");
    await act(async () => jest.runOnlyPendingTimers());
    expect(button("전체 보기")).toBeOnTheScreen();
    expect(focused()).toEqual([]);
    jest.useRealTimers();
  });

  test("닫자마자 이동해도 보내지 않는다", async () => {
    jest.useFakeTimers();
    const { goTo } = await renderScreen(twoWindows);
    await press("전체 보기");
    await act(async () => jest.runOnlyPendingTimers());
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await press("닫기");
    await goTo("/brawlers");
    await act(async () => jest.runOnlyPendingTimers());
    expect(focused()).toEqual([]);
    jest.useRealTimers();
  });

  test("이동하지 않았는데 연 버튼이 사라졌으면 보내지 않는다", async () => {
    jest.useFakeTimers();
    function Removable() {
      const [shown, setShown] = useState(true);
      return shown ? (
        <Opening name="전체 보기" title="어려운 상대">
          <Pressable role="button" aria-label="지우기" onPress={() => setShown(false)} />
        </Opening>
      ) : null;
    }
    await renderScreen(<Removable />);
    await press("전체 보기");
    await act(async () => jest.runOnlyPendingTimers());
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await press("지우기");
    await act(async () => jest.runOnlyPendingTimers());
    expect(title("어려운 상대")).toBeNull();
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
