import { fireEvent, screen } from "@testing-library/react-native";
import { Dimensions, Platform, processColor } from "react-native";
import { Button } from "~/ds/Button";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { Header, type HeaderProps } from "./Header";
import { ScreenScroll } from "./ScreenScroll";

/** 누를 수 있는 것의 이름. 화면 읽기 도구가 읽는 차례다. */
const names = () =>
  screen.container
    .queryAll(({ props }) => props.role === "link" || props.role === "button")
    .map((one) => one.props.accessibilityLabel ?? one.queryAll(({ type }) => type === "Text")[0]!.children.join(""));

const show = (props: Partial<HeaderProps>) => renderScreen(<Header menu={null} onPressCurrent={jest.fn()} {...props} />);
const narrow = (width: number) => Dimensions.set({ window: { ...Dimensions.get("window"), width } });
const android = () => jest.replaceProperty(Platform, "OS", "android");

const MENUS = ["브롤러", "이벤트", "랭킹"];

test("홈에는 로고와 검색이 없다", async () => {
  await show({ variant: "home" });
  expect(names()).toEqual(MENUS);
});

test("검색 화면에는 검색이 없다", async () => {
  android();
  await show({ variant: "search" });
  expect(names()).toEqual(["ImStarGG", ...MENUS]);
});

test("안드로이드에는 뒤로 버튼이 없다", async () => {
  android();
  narrow(320);
  await show({ menu: "brawlers", parent: true });
  expect(names()).toEqual(["ImStarGG", ...MENUS, "통합 검색"]);
});

test("iOS 의 안쪽 화면은 뒤로 버튼이 있고 폭 320 에서는 로고가 없다", async () => {
  narrow(332);
  await show({});
  expect(names()).toEqual(["뒤로", "ImStarGG", ...MENUS, "통합 검색"]);
  narrow(320);
  await show({});
  expect(names()).toEqual(["뒤로", ...MENUS, "통합 검색"]);
  await show({ menu: "brawlers", parent: true });
  expect(names()).toEqual(["뒤로", ...MENUS, "통합 검색"]);
  await show({ variant: "search" });
  expect(names()).toEqual(["뒤로", ...MENUS]);
});

test("뒤로 버튼은 켜진 메뉴와 같은 흰색이고 검색은 흐리다", async () => {
  await show({});
  const strokes = screen.container.queryAll(({ type }) => type === "RNSVGPath").map(({ props }) => props.stroke.payload);
  expect(strokes).toEqual([processColor(colors["header-ink"]), processColor(colors["header-ink-2"])]);
});

test("iOS 의 목록은 뒤로 버튼이 없고 좁아도 로고가 남는다", async () => {
  narrow(320);
  await show({ menu: "brawlers" });
  expect(names()).toEqual(["ImStarGG", ...MENUS, "통합 검색"]);
});

test("켜진 메뉴만 골라진 것으로 읽힌다", async () => {
  const selected = () => screen.getAllByRole("link", { selected: true });
  await show({ menu: "events" });
  expect(selected()).toEqual([screen.getByRole("link", { name: "이벤트" })]);
  await show({ menu: "rankings", parent: true });
  expect(selected()).toEqual([screen.getByRole("link", { name: "랭킹" })]);
});

test("켜진 메뉴를 목록에서 누르면 부른 쪽에 알린다", async () => {
  const onPressCurrent = jest.fn();
  await show({ menu: "events", onPressCurrent });
  await fireEvent.press(screen.getByRole("link", { name: "이벤트" }));
  expect(onPressCurrent).toHaveBeenCalledTimes(1);
});

test("메뉴가 본문보다 먼저 읽힌다", async () => {
  await renderScreen(
    <ScreenScroll menu="brawlers">
      <Button variant="primary" onPress={jest.fn()}>다시 시도</Button>
    </ScreenScroll>,
  );
  expect(names()).toEqual(["ImStarGG", ...MENUS, "통합 검색", "다시 시도"]);
  // 안드로이드는 위쪽 끝이 높은 것부터 읽는다. 헤더의 묶음은 화면 맨 위, 본문은 상태 줄 아래에서 시작한다
  expect(screen.getByTestId("screen-top")).toHaveStyle({ position: "absolute", top: 0 });
  expect(screen.getByTestId("screen-top")).toHaveProp("collapsable", false);
  expect(screen.getByTestId("scroll").parent).toHaveStyle({ marginTop: 40 });
});
