import { render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import appJson from "../../app.json";
import { FontScaleProvider } from "./fontScale";
import { Surface } from "./Surface";
import { Text } from "./Text";
import { surfaceColors, tierColors } from "./tokens";

beforeEach(() => Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.15 } }));

test("크기 · 줄 높이 · 자간에 배율을 곱한다", async () => {
  await render(<Text type="metric-md">52%</Text>, { wrapper: FontScaleProvider });
  expect(screen.getByText("52%")).toHaveStyle({ fontSize: 22 * 1.15, lineHeight: 28 * 1.15, letterSpacing: -0.44 * 1.15 });
});

test("fixed 는 곱하지 않는다", async () => {
  await render(<Text type="metric-md" fixed>52%</Text>, { wrapper: FontScaleProvider });
  expect(screen.getByText("52%")).toHaveStyle({ fontSize: 22, lineHeight: 28, letterSpacing: -0.44 });
});

test("lines 는 줄 수와 말줄임을 준다", async () => {
  await render(<Text type="data" lines={2}>이름</Text>);
  expect(screen.getByText("이름").props).toMatchObject({ numberOfLines: 2, ellipsizeMode: "tail" });
});

test("color 는 놓인 면의 색으로 풀고, ink 는 받은 값을 그대로 쓴다", async () => {
  await render(
    <Surface name="profile">
      <Text type="data" color="ink-2">태그</Text>
      <Text type="tier" ink={tierColors.S.ink}>S</Text>
    </Surface>,
  );
  expect(screen.getByText("태그")).toHaveStyle({ color: surfaceColors.profile["ink-2"] });
  expect(screen.getByText("S")).toHaveStyle({ color: tierColors.S.ink });
});

test("align 과 자리를 정하는 style 이 닿는다", async () => {
  await render(<Text type="data" align="right" style={{ flexShrink: 1, marginLeft: 4 }}>48,210</Text>);
  expect(screen.getByText("48,210")).toHaveStyle({ textAlign: "right", flexShrink: 1, marginLeft: 4 });
});

test("underline 은 밑줄을 긋는다", async () => {
  await render(<><Text type="caption" underline>이용약관</Text><Text type="caption">고지</Text></>);
  expect(screen.getByText("이용약관")).toHaveStyle({ textDecorationLine: "underline" });
  expect(screen.getByText("고지")).not.toHaveStyle({ textDecorationLine: "underline" });
});

// 어긋나면 미리보기는 맞고 휴대폰만 기기 글꼴로 나온다
test("글꼴 이름이 안드로이드 빌드에 넣는 이름과 같다", async () => {
  await render(<Text type="data">이름</Text>);
  const { fontFamily } = StyleSheet.flatten(screen.getByText("이름").props.style);
  const fonts = expect.arrayContaining([expect.objectContaining({ fontFamily })]);
  expect(appJson.expo.plugins).toContainEqual(["expo-font", expect.objectContaining({ android: { fonts } })]);
});

test("안드로이드 빌드에 넣는 굵기마다 제 파일이 있다", () => {
  const fontDefinitions = [400, 500, 600, 700, 800].map((weight) => ({ path: `./src/ds/fonts/ImstarggSans-${weight}.ttf`, weight }));
  const fonts = expect.arrayContaining([expect.objectContaining({ fontDefinitions })]);
  expect(appJson.expo.plugins).toContainEqual(["expo-font", expect.objectContaining({ android: { fonts } })]);
});

test("모든 글자에 우리 글꼴과 고른 숫자 폭을 쓰고, 기기의 자동 확대와 오른쪽 쓰기를 끈다", async () => {
  await render(<Text type="data">48,210</Text>);
  expect(screen.getByText("48,210")).toHaveStyle({ fontFamily: "ImstarggSans", fontVariant: ["tabular-nums"], writingDirection: "ltr" });
  expect(screen.getByText("48,210").props.allowFontScaling).toBe(false);
});
