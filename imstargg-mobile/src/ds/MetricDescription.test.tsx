import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Pressable, processColor, View, type HostInstance, type ViewProps } from "react-native";
import { renderScreen } from "../../tests/setup/render";
import { MetricDescription } from "./MetricDescription";
import { Surface } from "./Surface";
import { Text } from "./Text";
import { colors, surfaceColors } from "./tokens";

const TEXT = "전투 100판에 이 브롤러가 나온 횟수예요.";
const pickRate = <MetricDescription metric="픽률" text={TEXT} />;

const mark = () => screen.getByRole("button", { name: "픽률 설명", includeHiddenElements: true });
const markColor = () => mark().queryAll(({ type }) => type === "RNSVGPath")[0]!.props.stroke.payload;
const close = () => fireEvent.press(screen.getByRole("button", { name: "닫기" }));

test("누르면 뜻이 뜨고 밖을 누르면 닫힌다", async () => {
  await renderScreen(pickRate);
  expect(mark()).toBeCollapsed();
  expect(screen.queryByText(TEXT)).toBeNull();
  await fireEvent.press(mark());
  expect(mark()).toBeExpanded();
  expect(screen.getByText(TEXT)).toBeOnTheScreen();
  await close();
  expect(screen.queryByText(TEXT)).toBeNull();
});

test("지표 설명은 정렬을 부르지 않는다", async () => {
  const sort = jest.fn();
  await renderScreen(
    <Pressable role="button" aria-label="픽률" onPress={sort}>
      <Text type="label">픽률</Text>
      {pickRate}
    </Pressable>,
  );
  await fireEvent.press(mark());
  expect(screen.getByText(TEXT)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText(TEXT));
  await close();
  expect(sort).not.toHaveBeenCalled();
});

test("열면 뜻으로, 닫으면 물음표로 읽기 초점을 보낸다", async () => {
  const focused = () =>
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target]) => {
      const { props } = target as unknown as { props: ViewProps };
      return props.accessibilityLabel ?? props.children;
    });
  await renderScreen(pickRate);
  await fireEvent.press(mark());
  await waitFor(() => expect(focused()).toEqual([TEXT]));
  await close();
  await waitFor(() => expect(focused()).toEqual([TEXT, "픽률 설명"]));
});

test("오른쪽에 240 이 들지 않으면 오른쪽 끝을 맞추고, 아래에 다섯 줄이 들지 않으면 위로 뜬다", async () => {
  const at = { x: 180, y: 720, width: 44, height: 44 };
  jest.spyOn(View.prototype as unknown as HostInstance, "getBoundingClientRect").mockImplementation(function (this: { props: ViewProps }) {
    return (this.props.role === "button" ? at : { x: 0, y: 0, width: 412, height: 915 }) as DOMRect;
  });
  await renderScreen(pickRate);
  await fireEvent.press(mark());
  expect(screen.getByTestId("float").parent).toHaveStyle({ flexDirection: "row-reverse", bottom: 199 });
});

test("창의 폭은 240 을 넘지 않는다", async () => {
  await renderScreen(pickRate);
  await fireEvent.press(mark());
  // 창의 테두리가 양옆에 1 씩 있다
  expect(screen.getByText(TEXT)).toHaveStyle({ maxWidth: 238 });
});

test("떠 있는 동안 물음표가 진해지고, 뜻은 어디서 열어도 밝은 면의 색이다", async () => {
  await renderScreen(<Surface name="profile">{pickRate}</Surface>);
  expect(markColor()).toBe(processColor(surfaceColors.profile["ink-3"]));
  await fireEvent.press(mark());
  expect(markColor()).toBe(processColor(surfaceColors.profile.ink));
  expect(screen.getByText(TEXT)).toHaveStyle({ color: colors.ink });
});

test("누르는 범위는 44 이고 자리는 이름과의 틈 2 와 그림 14 만 차지한다", async () => {
  await renderScreen(pickRate);
  expect(mark()).toHaveStyle({ width: 44, height: 44, marginTop: -16, marginRight: -15, marginBottom: -14, marginLeft: -13 });
});

test("정렬 단추 뒤에서는 왼쪽으로 그림에서 2 까지만 닿고 모자란 폭은 오른쪽으로 넓힌다. 그림의 자리는 같다", async () => {
  await renderScreen(<MetricDescription metric="평균 순위" text={TEXT} place="head-sort" />);
  // 왼쪽 여백 2 뒤가 그림이고, 줄에서는 똑같이 틈 2 와 그림 14 만 차지한다
  expect(screen.getByRole("button", { name: "평균 순위 설명" })).toHaveStyle({
    width: 44, height: 44, alignItems: "flex-start", paddingLeft: 2, marginTop: -16, marginRight: -28, marginBottom: -14, marginLeft: 0,
  });
});

test("표의 머리칸에서는 그림의 자리가 글자 줄과 같다", async () => {
  await renderScreen(<MetricDescription metric="픽률" text={TEXT} place="head" />);
  expect(mark()).toHaveStyle({ width: 44, height: 44, marginTop: -16, marginRight: -15, marginBottom: -14, marginLeft: -13 });
});
