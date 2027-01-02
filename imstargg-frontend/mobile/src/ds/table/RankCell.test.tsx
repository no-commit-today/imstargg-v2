import { render, screen } from "@testing-library/react-native";
import { colors, tierColors } from "~/ds/tokens";
import { DimContext } from "./cells";
import { RankCell, rankText, type RankChange } from "./RankCell";

test("순위 셋은 배지이고 넷째부터 글자다", async () => {
  await render(<RankCell rank={1} change={0} />);
  for (const [rank, tier] of [[1, "S"], [2, "A"], [3, "B"]] as const) {
    await screen.rerender(<RankCell rank={rank} change={0} />);
    expect(screen.getByRole("img", { name: `${rank}위` })).toBeOnTheScreen();
    expect(screen.getByText(String(rank))).toHaveStyle({ color: tierColors[tier].ink });
  }
  for (const rank of [4, 11]) {
    await screen.rerender(<RankCell rank={rank} change={0} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText(String(rank))).toHaveStyle({ color: colors["ink-2"] });
  }
});

test("오르면 ▲, 내리면 ▼, 새로 들면 신규이고 그대로면 비운다", async () => {
  const marks: [change: RankChange, mark: string, color: string][] = [[2, "▲2", colors.up], [-1, "▼1", colors.down], ["new", "신규", colors["ink-3"]]];
  await render(<RankCell rank={5} change={0} />);
  expect(screen.getAllByText(/./)).toHaveLength(1);
  for (const [change, mark, color] of marks) {
    await screen.rerender(<RankCell rank={5} change={change} />);
    expect(screen.getByText(mark)).toHaveStyle({ color });
  }
});

test("읽는 글은 순위와 변동이고, 그대로면 순위만이다", () => {
  expect([rankText(2, -1), rankText(6, 3), rankText(1, "new"), rankText(5, 0)]).toEqual(["2위, 1계단 내림", "6위, 3계단 오름", "1위, 신규 진입", "5위"]);
});

test("흐린 줄에서는 순위와 변동이 `ink-3` 이다", async () => {
  await render(<DimContext value><RankCell rank={6} change={3} /></DimContext>);
  for (const text of ["6", "▲3"]) expect(screen.getByText(text)).toHaveStyle({ color: colors["ink-3"] });
});
