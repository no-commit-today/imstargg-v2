import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { LoadingRows } from "./LoadingRows";

type Host = typeof screen.container;
const styleOf = (one: Host) => StyleSheet.flatten(one.props.style);
const rows = () => screen.getByTestId("loading-brawlers").children as Host[];
/** 한 줄의 덩어리. 초상 · 이름 · 역할 · 티어 · 승률 · 픽률의 차례다. */
const blocks = (row: Host) => row.queryAll(({ props }) => props["aria-hidden"] === true);

test("덩어리가 이름 칸을 넘지 않는다", async () => {
  await renderScreen(<LoadingRows showPickRate />);
  const names = rows().map((row) => blocks(row)[1]!);
  // 폭을 정하면 좁은 화면에서 티어의 열로 넘어간다
  expect(names.map((name) => styleOf(name).width)).toEqual(Array(12).fill("100%"));
  expect(names.map((name) => styleOf(name.parent!).maxWidth)).toEqual([72, 90, 56, 84, 64, 92, 60, 88, 76, 86, 68, 80]);
});

test("픽률의 덩어리는 열이 있을 때만 있다", async () => {
  const { unmount } = await renderScreen(<LoadingRows showPickRate />);
  expect(blocks(rows()[0]!).map((one) => styleOf(one).width)).toEqual([52, "100%", 16, 24, 44, 36]);
  await unmount();
  await renderScreen(<LoadingRows showPickRate={false} />);
  expect(blocks(rows()[0]!).map((one) => styleOf(one).width)).toEqual([52, "100%", 16, 24, 44]);
});
