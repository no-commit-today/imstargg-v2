import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { PLAYER_RANKING_COLUMNS } from "~/features/ranking-row/PlayerRankingRow";
import { renderScreen } from "../../../tests/setup/render";
import { LoadingRows } from "./LoadingRows";

type Host = typeof screen.container;
const styleOf = (one: Host) => StyleSheet.flatten(one.props.style);
/** 줄마다의 덩어리. 순위 · 얼굴 · 이름 · 작은 줄 · 트로피의 차례다. */
const rows = () => (screen.getByTestId("loading-rankings").children as Host[]).map((row) => row.queryAll(({ props }) => props["aria-hidden"] === true));

test("덩어리는 이름 칸을 넘지 않는다", async () => {
  await renderScreen(<LoadingRows columns={PLAYER_RANKING_COLUMNS} />);
  expect(screen.getByTestId("loading-rankings")).toBeBusy();
  // 폭을 정하면 좁은 화면에서 트로피의 열로 넘어간다
  expect(rows().map((row) => row.map((one) => styleOf(one).width))).toEqual(Array(14).fill([24, 32, "100%", "100%", 56]));
  const widest = (at: number) => rows().map((row) => styleOf(row[at]!.parent!).maxWidth);
  expect(widest(2)).toEqual([72, 90, 56, 84, 64, 92, 60, 88, 76, 86, 68, 80, 72, 90]);
  expect(widest(3)).toEqual(Array(14).fill(64));
});
