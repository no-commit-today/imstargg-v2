import { fireEvent, isHiddenFromAccessibility, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import appJson from "../../app.json";
import { GameText } from "./GameText";

const drawn = (type: string) => screen.container.queryAll((node) => node.type === type);
const layers = () => drawn("RNSVGTSpan").map((span) => span.props.content);
const layout = (text: string, width: number) => fireEvent(screen.getByText(text), "layout", { nativeEvent: { layout: { width } } });

test("`GameText` 는 한 번만 읽힌다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  expect(screen.getAllByText("콜트")).toHaveLength(1);
  expect(isHiddenFromAccessibility(drawn("RNSVGSvgView")[0]!)).toBe(true);
});

test("넘치는 이름은 말줄임하고 들어가는 이름은 그대로다", async () => {
  await render(<GameText size="band">5대5 클린 아웃</GameText>);
  await layout("5대5 클린 아웃", 70);
  expect(layers()).toEqual(["5대5 클린 …", "5대5 클린 …", "5대5 클린 …"]);
  // 읽는 글은 줄이지 않는다
  expect(screen.getByText("5대5 클린 아웃")).toBeOnTheScreen();

  await screen.rerender(<GameText size="band">솔로 쇼다운</GameText>);
  await layout("솔로 쇼다운", 70);
  expect(layers()).toEqual(["솔로 쇼다운", "솔로 쇼다운", "솔로 쇼다운"]);
});

// 어긋나면 미리보기는 맞고 휴대폰만 기기 글꼴로 나온다
test("글꼴 이름이 안드로이드 빌드에 넣는 파일의 이름과 같다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  const { fontFamily } = StyleSheet.flatten(screen.getByText("콜트").props.style);
  const fonts = expect.arrayContaining([`./src/ds/fonts/${fontFamily}.otf`]);
  expect(appJson.expo.plugins).toContainEqual(["expo-font", expect.objectContaining({ android: { fonts } })]);
});
