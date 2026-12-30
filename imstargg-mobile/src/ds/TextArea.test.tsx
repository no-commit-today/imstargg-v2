import { isHiddenFromAccessibility, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { Dimensions, Platform } from "react-native";
import { FontScaleProvider } from "./fontScale";
import { Surface } from "./Surface";
import { TextArea } from "./TextArea";
import { colors, surfaceColors } from "./tokens";

const base = { label: "의견", value: "", onValueChange: jest.fn(), maxLength: 2000 };
const input = () => screen.getByLabelText("의견");

/** 화면처럼 적은 글을 되돌려 주는 칸. */
function Typing() {
  const [value, setValue] = useState("");
  return <TextArea {...base} value={value} onValueChange={setValue} />;
}

test("칸은 보이는 이름으로 읽히고 이름을 두 번 읽지 않는다", async () => {
  await render(<TextArea {...base} />);
  expect(screen.getAllByLabelText("의견")).toHaveLength(1);
  expect(input()).toHaveProp("multiline", true);
  const label = screen.getByText("의견", { includeHiddenElements: true });
  expect(label).toHaveStyle({ fontSize: 14, fontWeight: 600, color: colors["ink-2"] });
  expect(isHiddenFromAccessibility(label)).toBe(true);
});

test("적은 만큼과 끝을 세 자리마다 끊어 보인다", async () => {
  await render(<Typing />);
  expect(screen.getByText("0 / 2,000")).toBeOnTheScreen();
  await userEvent.type(input(), "콜트로\n이겼는데");
  expect(input()).toHaveDisplayValue("콜트로\n이겼는데");
  expect(screen.getByText("8 / 2,000")).toBeOnTheScreen();
  await screen.rerender(<TextArea {...base} value={"가".repeat(1234)} />);
  expect(screen.getByText("1,234 / 2,000")).toBeOnTheScreen();
});

test("끝보다 길게 적지 못한다", async () => {
  await render(<TextArea {...base} maxLength={1950} />);
  expect(input()).toHaveProp("maxLength", 1950);
  expect(screen.getByText("0 / 1,950")).toBeOnTheScreen();
});

test("안드로이드에서 글이 위에서 시작한다", async () => {
  await render(<TextArea {...base} />);
  expect(input()).toHaveStyle({ textAlignVertical: "top" });
});

test("글자를 키우면 칸도 같은 배율로 커진다", async () => {
  await render(<TextArea {...base} />, { wrapper: FontScaleProvider });
  // 여섯 줄과 위아래 여백 12
  expect(input()).toHaveStyle({ fontSize: 16, lineHeight: 20, height: 6 * 20 + 24 });
  await screen.unmount();
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 2 } });
  await render(<TextArea {...base} />, { wrapper: FontScaleProvider });
  expect(input().props.allowFontScaling).toBe(false);
  expect(input()).toHaveStyle({ fontSize: 16 * 1.3, lineHeight: 20 * 1.3, height: 6 * 20 * 1.3 + 24 });
});

test("`lines` 만큼 보인다", async () => {
  await render(<TextArea {...base} lines={3} />);
  expect(input()).toHaveStyle({ height: 3 * 20 + 24 });
});

test("놓인 면의 채움을 쓴다", async () => {
  await render(<TextArea {...base} />);
  expect(input()).toHaveStyle({ backgroundColor: surfaceColors.canvas["control-bg"] });
  await screen.rerender(<Surface name="float"><TextArea {...base} /></Surface>);
  expect(input()).toHaveStyle({ backgroundColor: surfaceColors.float["control-bg"], color: colors.ink });
});

// 안드로이드의 selectionColor 는 고른 글의 바탕을 그대로 칠한다. 글자와 같은 색이면 글이 보이지 않는다
test("커서는 글자의 색이고, 안드로이드는 고른 글의 바탕을 칠하지 않는다", async () => {
  await render(<TextArea {...base} />);
  expect(input()).toHaveProp("selectionColor", colors.ink);
  await screen.unmount();
  jest.replaceProperty(Platform, "OS", "android");
  await render(<TextArea {...base} />);
  expect(input().props).toMatchObject({ cursorColor: colors.ink, selectionHandleColor: colors.ink });
  expect(input().props.selectionColor).toBeUndefined();
});
