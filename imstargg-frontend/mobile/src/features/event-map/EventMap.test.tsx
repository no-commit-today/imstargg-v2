import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { EventMap } from "./EventMap";

const MAP = "https://cdn.test/map.webp";
const ICON = "https://cdn.test/gem-grab.webp";
const EVENT: BattleEvent = {
  id: 15000007,
  mapName: "암석 광산",
  mapImageUrl: MAP,
  mode: { id: 0, name: "젬그랩", iconImageUrl: ICON, resultType: "RESULT", colorKey: "gem-grab" },
};

type Host = typeof screen.container;
const show = (over: Partial<ComponentProps<typeof EventMap>> = {}) => render(<EventMap event={EVENT} left={null} {...over} />);
const styleOf = (one: Host) => StyleSheet.flatten(one.props.style);
const pictures = () => screen.container.queryAll(({ type }) => String(type).includes("ExpoImage"));
const urls = () => pictures().map(({ props }) => props.recyclingKey);

test("그림이 없으면 모드 아이콘이고, 받지 못하면 아이콘으로 바꾸지 않는다", async () => {
  await show({ event: { ...EVENT, mapImageUrl: null } });
  expect(urls()).toEqual([ICON]);
  expect(styleOf(pictures()[0]!)).toMatchObject({ width: 40, height: 40 });
  await screen.rerender(<EventMap event={EVENT} left={null} />);
  expect(urls()).toEqual([MAP]);
  await fireEvent(pictures()[0]!, "error", { nativeEvent: { error: "404" } });
  expect(urls()).toEqual([MAP]);
});

test("모드를 모르고 그림도 없으면 비워 둔다", async () => {
  await show({ event: { ...EVENT, mode: null, mapImageUrl: null } });
  expect(urls()).toEqual([]);
});

test("남은 시간이 없으면 칩이 없다", async () => {
  await show();
  expect(screen.container.queryAll(({ type }) => type === "Text")).toEqual([]);
  await screen.rerender(<EventMap event={EVENT} left="48분 남음" />);
  expect(screen.getByText("48분 남음")).toBeOnTheScreen();
});

test("그림은 이름을 줄 때만 읽히고, 대신 선 아이콘은 읽히지 않는다", async () => {
  await show();
  expect(screen.queryAllByRole("img")).toEqual([]);
  await screen.rerender(<EventMap event={EVENT} left={null} alt="암석 광산 맵" />);
  expect(screen.getByRole("img", { name: "암석 광산 맵" })).toBeOnTheScreen();
  await screen.rerender(<EventMap event={{ ...EVENT, mapImageUrl: null }} left={null} alt="암석 광산 맵" />);
  expect(screen.queryAllByRole("img")).toEqual([]);
});

test("안쪽 여백은 그림과 아이콘만 들이고 칩은 칸의 왼쪽 위 그대로다", async () => {
  const inset = { top: 12, right: 20, bottom: 12, left: 8 };
  const chip = () => styleOf(screen.getByText("48분 남음").parent!);
  await show({ left: "48분 남음" });
  expect(styleOf(pictures()[0]!)).toMatchObject({ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 });
  expect(chip()).toMatchObject({ position: "absolute", top: 8, left: 8, height: 24 });
  await screen.rerender(<EventMap event={EVENT} left="48분 남음" inset={inset} />);
  expect(styleOf(pictures()[0]!)).toMatchObject({ position: "absolute", ...inset });
  expect(chip()).toMatchObject({ top: 8, left: 8 });
  await screen.rerender(<EventMap event={{ ...EVENT, mapImageUrl: null }} left={null} inset={inset} />);
  expect(styleOf(pictures()[0]!.parent!)).toMatchObject({ position: "absolute", ...inset, alignItems: "center", justifyContent: "center" });
});
