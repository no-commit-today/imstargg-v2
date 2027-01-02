import { act, fireEvent, screen } from "@testing-library/react-native";
import { createRef } from "react";
import { Dimensions, View, type HostInstance } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { Button } from "../Button";
import { Surface } from "../Surface";
import { Text } from "../Text";
import { colors, surfaceColors } from "../tokens";
import { AnchoredOverlay } from "./AnchoredOverlay";
import type { Anchor } from "./place";

const ANCHOR: Anchor = { box: { x: 16, y: 104, width: 152, height: 44 }, area: { width: 412, height: 915 } };
const onClose = jest.fn();

function menu(anchor = ANCHOR) {
  return (
    <View testID="opened-from">
      <AnchoredOverlay anchor={anchor} width={200} height={398} onClose={onClose} opener={createRef<HostInstance>()}>
        {(room) => <Text type="data">{`남은 높이 ${room}`}</Text>}
      </AnchoredOverlay>
    </View>
  );
}

test("내용을 뿌리에 그리고 `room` 을 넘긴다", async () => {
  await renderScreen(menu());
  expect(screen.getByTestId("float")).toHaveTextContent("남은 높이 723");
  expect(screen.getByTestId("opened-from", { includeHiddenElements: true })).toBeEmptyElement();
  expect(screen.getByTestId("float").parent).toHaveStyle({ position: "absolute", left: 16, right: 16, top: 152, flexDirection: "row" });
});

test("오른쪽 끝에서 열면 오른쪽에서부터 놓는다", async () => {
  await renderScreen(menu({ ...ANCHOR, box: { x: 249, y: 664, width: 131, height: 44 } }));
  expect(screen.getByTestId("float").parent).toHaveStyle({ bottom: 255, flexDirection: "row-reverse" });
});

test("창이 넓어지면 옆의 빈칸이 줄고, 빈칸은 누름을 가로막지 않는다", async () => {
  await renderScreen(menu({ ...ANCHOR, box: { ...ANCHOR.box, x: 40 } }));
  const row = screen.getByTestId("float").parent!;
  expect(row).toHaveStyle({ pointerEvents: "box-none" });
  expect(row.children[0]).toHaveStyle({ flexBasis: 24, flexShrink: 1, pointerEvents: "none" });
  expect(screen.getByTestId("float")).toHaveStyle({ maxWidth: "100%" });
});

test("뒤를 덮지 않고, 밖을 누르면 닫힌다", async () => {
  await renderScreen(menu());
  const outside = screen.getByRole("button", { name: "닫기" });
  expect(outside).not.toHaveStyle({ backgroundColor: colors.scrim });
  await fireEvent.press(outside);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("화면의 크기가 바뀌면 잰 자리가 맞지 않아 닫힌다", async () => {
  await renderScreen(menu());
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => Dimensions.set({ window: { ...Dimensions.get("window"), width: 915, height: 412 } }));
  expect(onClose).toHaveBeenCalled();
});

test("어두운 머리에서 연 창의 글자는 밝은 면의 색이다", async () => {
  await renderScreen(
    <Surface name="profile">
      <AnchoredOverlay anchor={ANCHOR} width={200} height={44} onClose={onClose} opener={createRef<HostInstance>()}>
        {() => <Button variant="secondary" onPress={jest.fn()}>시즌 50</Button>}
      </AnchoredOverlay>
    </Surface>,
  );
  expect(screen.getByText("시즌 50")).toHaveStyle({ color: colors.ink });
  expect(screen.getByText("시즌 50").parent).toHaveStyle({ backgroundColor: surfaceColors.float["control-bg"] });
  expect(screen.getByTestId("float")).toHaveStyle({ backgroundColor: colors["surface-float"] });
});
