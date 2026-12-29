import { fireEvent, isHiddenFromAccessibility, render, screen } from "@testing-library/react-native";
import { Dimensions, processColor, StyleSheet } from "react-native";
import appJson from "../../app.json";
import { FontScaleProvider } from "./fontScale";
import { GameText } from "./GameText";
import { colors } from "./tokens";

const drawn = (type: string) => screen.container.queryAll((node) => node.type === type);
/** 아래부터 그림자 · 외곽선 · 맨 위. */
const letters = () => drawn("RNSVGText").map((text) => text.props);
const layers = () => drawn("RNSVGTSpan").map((span) => span.props.content);
const layout = (text: string, width: number) => fireEvent(screen.getByText(text), "layout", { nativeEvent: { layout: { width } } });

test("이름은 제목으로 한 번만 읽힌다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  expect(screen.getAllByText("콜트")).toEqual([screen.getByRole("heading", { name: "콜트" })]);
  expect(isHiddenFromAccessibility(drawn("RNSVGSvgView")[0]!)).toBe(true);
  // 띠의 모드 이름은 화면의 제목이 아니다
  await screen.rerender(<GameText size="band">젬그랩</GameText>);
  expect(screen.queryByRole("heading")).toBeNull();
  expect(screen.getAllByText("젬그랩")).toHaveLength(1);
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

test("그림자와 외곽선은 `game-stroke`, 맨 위는 `game-ink` 로 칠한다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  const [dark, light] = [processColor(colors["game-stroke"]), processColor(colors["game-ink"])];
  expect(letters().map(({ fill, stroke }) => [fill.payload, stroke?.payload])).toEqual([[dark, undefined], [dark, dark], [light, undefined]]);
});

test("글자 배율 1.3 에서 폭과 자리에 배율을 곱하고, 넘치면 줄인다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(<GameText size="name">스파이크</GameText>, { wrapper: FontScaleProvider });
  expect(screen.getByText("스파이크")).toHaveStyle({ fontSize: 26, lineHeight: 36.4 });
  // 글자의 폭 99.84 를 올리고 외곽선의 자리 3 을 양옆에 둔다
  expect(drawn("RNSVGSvgView")[0]!.props).toMatchObject({ width: 106, height: 36.4 });
  const at = (y: number) => ({ font: { fontSize: 26 }, x: [3], y: [expect.closeTo(y)] });
  expect(letters()).toMatchObject([at(26), { ...at(23.4), strokeWidth: 4.16 }, at(23.4)]);

  // 1배의 글자(76.8)면 들어가는 자리다
  await layout("스파이크", 80);
  expect(layers()).toEqual(["스파…", "스파…", "스파…"]);
});

describe("쓸 폭을 준 이름", () => {
  /** 글자 여섯의 폭은 크기의 5.76 배다. */
  const long = (width: number) => <GameText size="name" width={width}>다이너마이크</GameText>;
  const sizeOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).fontSize;

  test("폭을 주면 첫 그림부터 줄어 있다", async () => {
    await render(long(80));
    const fit = 80 / (20 * 5.76);
    expect(layers()).toEqual(["다이너마이크", "다이너마이크", "다이너마이크"]);
    expect(sizeOf("다이너마이크")).toBeCloseTo(20 * fit);
    // 외곽선과 그림자가 글자와 같은 비율로 줄고, 줄의 높이와 가운데는 그대로다
    const at = (y: number) => ({ font: { fontSize: expect.closeTo(20 * fit) }, y: [expect.closeTo(y)] });
    const baseline = 14 + 4 * fit;
    expect(letters()).toMatchObject([at(baseline + 2 * fit), { ...at(baseline), strokeWidth: expect.closeTo(3.2 * fit) }, at(baseline)]);
    expect(drawn("RNSVGSvgView")[0]!.props.height).toBe(28);
    expect(screen.getByText("다이너마이크")).toHaveStyle({ lineHeight: 28 });

    // 재지 않는다
    await layout("다이너마이크", 40);
    expect(sizeOf("다이너마이크")).toBeCloseTo(20 * fit);
    expect(layers()[0]).toBe("다이너마이크");
  });

  test("들어가는 이름은 제 크기다", async () => {
    await render(<GameText size="name" width={80}>콜트</GameText>);
    expect(sizeOf("콜트")).toBe(20);
  });

  test("13 까지 줄이고 그래도 넘치면 끝을 줄인다", async () => {
    await render(long(75));
    expect(sizeOf("다이너마이크")).toBeCloseTo(75 / 5.76);
    expect(layers()[0]).toBe("다이너마이크");
    await screen.rerender(long(60));
    expect(sizeOf("다이너마이크")).toBe(13);
    expect(layers()).toEqual(["다이너…", "다이너…", "다이너…"]);
    // 읽는 글은 줄이지 않는다
    expect(screen.getByRole("heading", { name: "다이너마이크" })).toBeOnTheScreen();
  });

  test("글자를 키워도 그 폭까지만 커지고, 줄의 높이는 배율을 따른다", async () => {
    Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
    await render(long(132), { wrapper: FontScaleProvider });
    expect(sizeOf("다이너마이크")).toBeCloseTo(132 / 5.76);
    expect(screen.getByText("다이너마이크")).toHaveStyle({ lineHeight: 36.4 });
    await screen.rerender(long(60));
    expect(sizeOf("다이너마이크")).toBe(13);
  });
});

test("외곽선의 자리만큼 안쪽을 비우고 그만큼 밖으로 뻗는다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  const [x] = letters()[0]!.x;
  expect(screen.getByText("콜트").parent).toHaveStyle({ paddingHorizontal: x, marginHorizontal: -x });
});

// 어긋나면 미리보기는 맞고 휴대폰만 기기 글꼴로 나온다
test("글꼴 이름이 안드로이드 빌드에 넣는 파일의 이름과 같다", async () => {
  await render(<GameText size="name">콜트</GameText>);
  const { fontFamily } = StyleSheet.flatten(screen.getByText("콜트").props.style);
  const fonts = expect.arrayContaining([`./src/ds/fonts/${fontFamily}.otf`]);
  expect(appJson.expo.plugins).toContainEqual(["expo-font", expect.objectContaining({ android: { fonts } })]);
});
