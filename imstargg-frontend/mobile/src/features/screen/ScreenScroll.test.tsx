import { act, fireEvent, screen } from "@testing-library/react-native";
import { ScrollView, StyleSheet, type ScrollViewInstance } from "react-native";
import { Text } from "~/ds/Text";
import { renderScreen } from "../../../tests/setup/render";
import { ScreenScroll } from "./ScreenScroll";

const bottomSpace = () => StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).paddingBottom;

test("하단이 없으면 아래에 32 와 제스처 막대 자리를 비우고, 있으면 비우지 않는다", async () => {
  await renderScreen(<ScreenScroll menu={null} />);
  expect(bottomSpace()).toBe(32 + 24);
  await renderScreen(<ScreenScroll menu={null} footer={<Text type="caption">비공식 팬 앱</Text>} />);
  expect(bottomSpace()).toBe(0);
  expect(screen.getByText("비공식 팬 앱")).toBeOnTheScreen();
});

test("켜진 메뉴를 다시 누르면 맨 위로", async () => {
  const scrollTo = jest.spyOn((ScrollView as unknown as { prototype: ScrollViewInstance }).prototype, "scrollTo");
  await renderScreen(<ScreenScroll menu="events" />);
  await fireEvent.press(screen.getByRole("link", { name: "이벤트" }));
  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
});

test("당기는 동그라미는 헤더 아래에서 나온다", async () => {
  const onRefresh = jest.fn(async () => undefined);
  await renderScreen(<ScreenScroll menu="events" onRefresh={onRefresh} />);
  const { props } = screen.getByTestId("scroll").props.refreshControl;
  expect(props).toMatchObject({ refreshing: false, progressViewOffset: 48 });
  await act(async () => props.onRefresh());
  expect(onRefresh).toHaveBeenCalledTimes(1);
});
