import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useRef, useState } from "react";
import { AccessibilityInfo, BackHandler, Dimensions, Keyboard, Platform, Pressable, StyleSheet, type HostInstance, type ViewProps } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { renderScreen } from "../../tests/setup/render";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Surface } from "./Surface";
import { colors, surfaceColors } from "./tokens";

const TITLE = "태그 찾는 법";

function Example({ table }: { table?: boolean }) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable ref={opener} role="button" aria-label="열기" onPress={() => setOpen(true)} />
      {open ? (
        <Dialog title={TITLE} table={table} opener={opener} onClose={() => setOpen(false)}>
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
test("제목이 길면 끝을 … 로 줄이고 닫기 버튼은 밀려나지 않는다", async () => {
  await open();
  expect(screen.getByRole("heading", { name: TITLE })).toHaveStyle({ flex: 1 });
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

test("내용은 창의 둥근 모서리 밖으로 나오지 않는다", async () => {
  await open();
  expect(screen.getByTestId("dialog")).toHaveStyle({ overflow: "hidden" });
});
