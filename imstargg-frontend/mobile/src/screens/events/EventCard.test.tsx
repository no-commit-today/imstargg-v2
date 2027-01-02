import { fireEvent, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { modeColors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { EventCard } from "./EventCard";

const EVENT: BattleEvent = {
  id: 15000007,
  mapName: "암석 광산",
  mapImageUrl: "https://cdn.test/map.webp",
  mode: { id: 0, name: "젬그랩", iconImageUrl: "https://cdn.test/gem-grab.webp", resultType: "RESULT", colorKey: "gem-grab" },
};

const show = (over: Partial<ComponentProps<typeof EventCard>> = {}) =>
  renderScreen(<EventCard event={EVENT} left="48분 남음" width={120} onPress={() => undefined} {...over} />);
const card = () => screen.getByRole("link");
const nameOf = () => card().props.accessibilityLabel;
const paints = () => card().queryAll(({ props }) => !!StyleSheet.flatten(props.style)?.backgroundColor, { includeSelf: true }).map(({ props }) => StyleSheet.flatten(props.style).backgroundColor);

test("카드를 한 문장으로 읽고 안의 그림은 따로 읽지 않는다", async () => {
  await show();
  expect(nameOf()).toBe("암석 광산, 젬그랩, 48분 남음");
  expect(card().props.accessible).toBe(true);
  expect(screen.queryAllByRole("img")).toEqual([]);
  // 받을 그림은 둘이다
  expect(card().queryAll(({ type }) => String(type).includes("ExpoImage"))).toHaveLength(2);
});

test("남은 시간이 없으면 읽지도 보이지도 않는다", async () => {
  await show({ left: null });
  expect(nameOf()).toBe("암석 광산, 젬그랩");
  expect(screen.queryByText(/남음/)).toBeNull();
});

test("모드가 없으면 이벤트라고 한다", async () => {
  await show({ event: { ...EVENT, mode: null } });
  expect(nameOf()).toBe("암석 광산, 이벤트, 48분 남음");
  expect(screen.getByText("이벤트")).toBeOnTheScreen();
  // 색이 없는 모드의 회색 띠와 흰 면이다
  expect(paints()).toEqual(expect.arrayContaining([modeColors.other.card, modeColors.other.bg]));
});

test("누르면 그 이벤트의 번호를 준다", async () => {
  const onPress = jest.fn();
  await show({ onPress });
  await fireEvent.press(card());
  expect(onPress.mock.calls).toEqual([[15000007]]);
});

// 이름의 폭을 잘못 주면 기기에서 … 없이 잘린다
test("좁은 카드의 긴 모드 이름은 띠에서 아이콘을 뺀 폭에 맞춘다", async () => {
  const drawn = () => card().queryAll(({ type }) => type === "RNSVGTSpan").map(({ props }) => props.content);
  await show({ width: 104, event: { ...EVENT, mode: { ...EVENT.mode!, name: "5대5 클린 아웃" } } });
  expect(drawn()).toEqual(Array(3).fill("5대5 클린 …"));
  await screen.unmount();
  await show({ width: 120, event: { ...EVENT, mode: { ...EVENT.mode!, name: "5대5 클린 아웃" } } });
  expect(drawn()).toEqual(Array(3).fill("5대5 클린 아웃"));
});
