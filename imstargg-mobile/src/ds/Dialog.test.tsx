import { act, fireEvent, isHiddenFromAccessibility, screen, waitFor } from "@testing-library/react-native";
import { createRef, useRef, useState, type ComponentProps } from "react";
import { AccessibilityInfo, BackHandler, DeviceEventEmitter, Dimensions, Keyboard, Platform, Pressable, StyleSheet, View, type HostInstance, type ScrollViewInstance, type ViewProps } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { renderScreen } from "../../tests/setup/render";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Surface } from "./Surface";
import { colors, surfaceColors } from "./tokens";

const TITLE = "태그 찾는 법";

function Example(props: Partial<ComponentProps<typeof Dialog>>) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable ref={opener} role="button" aria-label="열기" onPress={() => setOpen(true)} />
      {open ? (
        <Dialog title={TITLE} opener={opener} onClose={() => setOpen(false)} {...props}>
          <Button variant="secondary" onPress={jest.fn()}>클럽 태그</Button>
        </Dialog>
      ) : null}
    </>
  );
}

async function open(ui = <Example />) {
  await renderScreen(ui);
  await fireEvent.press(screen.getByRole("button", { name: "열기" }));
  expect(screen.getByRole("heading", { name: TITLE })).toBeOnTheScreen();
}

const scrollers = () => screen.getByTestId("dialog").queryAll(({ type }) => type === "RCTScrollView");

describe("막 · 닫기 · 뒤로 가기 셋으로 닫힌다", () => {
  test("막", async () => {
    await open();
    // 닫기 버튼이 따로 있어 막은 읽히지 않는다
    expect(screen.getAllByRole("button", { name: "닫기" })).toHaveLength(1);
    const scrim = screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.backgroundColor === colors.scrim)[0]!;
    expect(scrim).toHaveStyle({ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 });
    await fireEvent.press(scrim);
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("닫기", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("뒤로 가기", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const listen = jest.spyOn(BackHandler, "addEventListener");
    await open();
    await act(async () => void listen.mock.lastCall![1]({} as never));
    expect(screen.queryByTestId("dialog")).toBeNull();
  });
});

test("열면 제목으로, 닫으면 연 버튼으로 읽기 초점을 보낸다", async () => {
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const last = () => (focus.mock.lastCall?.[0] as unknown as { props: { role: string; accessibilityLabel?: string } } | undefined)?.props;
  await open();
  await waitFor(() => expect(last()?.role).toBe("heading"));
  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  await waitFor(() => expect(last()?.accessibilityLabel).toBe("열기"));
});

test("어두운 머리에서 연 창의 글자는 밝은 면의 색이다", async () => {
  await open(<Surface name="profile"><Example /></Surface>);
  expect(screen.getByRole("heading", { name: TITLE })).toHaveStyle({ color: colors.ink });
  expect(screen.getByText("클럽 태그")).toHaveStyle({ color: colors.ink });
  expect(screen.getByText("클럽 태그").parent).toHaveStyle({ backgroundColor: surfaceColors.float["control-bg"] });
  expect(screen.getByTestId("dialog")).toHaveStyle({ backgroundColor: colors["surface-float"] });
});

test("배율 1.3 이 창 안에도 닿는다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await open();
  expect(screen.getByRole("heading", { name: TITLE })).toHaveStyle({ fontSize: 16 * 1.3 });
  expect(screen.getByText("클럽 태그")).toHaveStyle({ fontSize: 14 * 1.3 });
});

test("본문의 스크롤은 `keyboardShouldPersistTaps` 가 `handled` 이고, 창을 열면 `Keyboard.dismiss` 를 부른다", async () => {
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await open();
  expect(scrollers().map(({ props }) => props.keyboardShouldPersistTaps)).toEqual(["handled"]);
  expect(dismiss).toHaveBeenCalledTimes(1);
});

test("`table` 이면 본문을 밀지 않고 좌우 여백 없이 둔다", async () => {
  await open(<Example table />);
  expect(scrollers()).toHaveLength(0);
  const [, body] = screen.getByTestId("dialog").children as { props: ViewProps }[];
  expect(StyleSheet.flatten(body!.props.style)).toEqual({ flexShrink: 1, paddingBottom: 8 });
});

// 웹의 글자는 적지 않아도 줄어들어 브라우저의 넘침 검사로는 보이지 않는다
test("제목은 두 줄까지 보이고 닫기 버튼은 밀려나지 않는다. 얼굴이 있으면 한 줄이다", async () => {
  await open();
  expect(screen.getByRole("heading", { name: TITLE }).parent).toHaveStyle({ flex: 1 });
  expect(screen.getByRole("heading", { name: TITLE })).toHaveProp("numberOfLines", 2);
  await screen.unmount();
  await open(<Example leading={<View />} />);
  expect(screen.getByRole("heading", { name: TITLE })).toHaveProp("numberOfLines", 1);
});

test("화면 끝에서 16 과 상태 줄 · 제스처 막대 가운데 큰 쪽을 띄우고, 폭은 448 까지 · `table` 이면 640 까지다", async () => {
  await open();
  expect(screen.getByTestId("dialog").parent).toHaveStyle({ paddingHorizontal: 16, paddingVertical: 56 });
  expect(screen.getByTestId("dialog")).toHaveStyle({ maxWidth: 448, maxHeight: "100%" });
  await screen.unmount();
  await open(<Example table />);
  expect(screen.getByTestId("dialog")).toHaveStyle({ maxWidth: 640, maxHeight: "100%" });
});

test("아래의 버튼 막대가 상태 줄보다 높은 기기에서는 그만큼 위아래를 띄운다", async () => {
  await open(<SafeAreaInsetsContext value={{ top: 24, bottom: 48, left: 0, right: 0 }}><Example /></SafeAreaInsetsContext>);
  expect(screen.getByTestId("dialog").parent).toHaveStyle({ paddingVertical: 64 });
});

test("자판이 뜨면 창이 그 위로 줄고 내려가면 돌아온다", async () => {
  await open();
  const area = () => StyleSheet.flatten(screen.getByTestId("dialog").parent!.props.style);
  const roomy = area();
  await act(async () => void DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 300 } }));
  // 자판의 높이에는 제스처 막대의 자리 24 가 없다. 위는 그대로다
  expect(area()).toEqual({ ...roomy, paddingBottom: 300 + 24 + 16 });
  await act(async () => void DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0 } }));
  expect(area()).toEqual(roomy);
});

test("자판이 뜬 채 열면 내려갈 자판을 따라 움직이지 않는다", async () => {
  await open();
  const area = () => StyleSheet.flatten(screen.getByTestId("dialog").parent!.props.style);
  const roomy = area();
  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  await act(async () => void DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 300 } }));
  await fireEvent.press(screen.getByRole("button", { name: "열기" }));
  expect(area()).toEqual(roomy);
  await act(async () => void DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0 } }));
  expect(area()).toEqual(roomy);
  // 창 안의 칸을 눌러 다시 뜬 자판은 피한다
  await act(async () => void DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 280 } }));
  expect(area()).toEqual({ ...roomy, paddingBottom: 280 + 24 + 16 });
  await act(async () => void DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0 } }));
});

test("내용은 창의 둥근 모서리 밖으로 나오지 않는다", async () => {
  await open();
  expect(screen.getByTestId("dialog")).toHaveStyle({ overflow: "hidden" });
});

describe("얼굴이 있는 머리", () => {
  const face = <View testID="face" />;
  /** 제목과 작은 줄. */
  const words = () => screen.getByRole("heading", { name: TITLE }).parent!.children as { props: ViewProps }[];

  test("얼굴을 주면 제목은 `title-4` 이고 그 아래에 작은 줄이 선다", async () => {
    await open(<Example leading={face} caption="Lv.11" />);
    expect(screen.getByRole("heading", { name: TITLE })).toHaveStyle({ fontSize: 16, lineHeight: 24, fontWeight: 600 });
    expect(screen.getByText("Lv.11")).toHaveStyle({ fontSize: 12, lineHeight: 16, color: colors["ink-3"] });
    expect(words()).toEqual([screen.getByRole("heading", { name: TITLE }), screen.getByText("Lv.11")]);
    const head = screen.getByTestId("dialog-head");
    expect(head).toHaveStyle({ gap: 12 });
    expect(head.children).toEqual([screen.getByTestId("face"), screen.getByRole("heading", { name: TITLE }).parent, screen.getByRole("button", { name: "닫기" })]);
  });

  test("작은 줄이 null 이면 자리만 비우고 읽지 않으며, 없으면 줄이 없다", async () => {
    await open(<Example leading={face} caption={null} />);
    const [, line] = words();
    expect(line).toHaveStyle({ lineHeight: 16 });
    expect(line).toHaveTextContent("\u00a0", { normalizer: (text) => text });
    expect(isHiddenFromAccessibility(line as never)).toBe(true);
    await screen.unmount();
    await open(<Example leading={face} />);
    expect(words()).toHaveLength(1);
  });

  test("얼굴이 없는 창의 머리는 그대로다", async () => {
    await open();
    expect(screen.getByRole("heading", { name: TITLE })).toHaveStyle({ fontSize: 16, lineHeight: 24, fontWeight: 700 });
    expect(screen.getByTestId("dialog-head")).toHaveStyle({ gap: 8, minHeight: 56, paddingLeft: 16, paddingRight: 4 });
    expect(words()).toHaveLength(1);
  });
});

test("`tall` 이면 내용이 짧아도 쓸 수 있는 높이를 다 쓴다", async () => {
  await open();
  expect(StyleSheet.flatten(screen.getByTestId("dialog").props.style).height).toBeUndefined();
  await screen.unmount();
  await open(<Example tall />);
  expect(screen.getByTestId("dialog")).toHaveStyle({ height: "100%", maxHeight: "100%" });
});

test("`scroller` 로 본문을 민다", async () => {
  const scroller = createRef<ScrollViewInstance>();
  await open(<Example scroller={scroller} />);
  expect(scroller.current!.scrollTo).toEqual(expect.any(Function));
});
