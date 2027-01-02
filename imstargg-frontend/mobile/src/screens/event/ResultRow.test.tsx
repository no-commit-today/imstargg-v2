import brawlers from "@fixtures/brawlers.json";
import { fireEvent, screen, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { ResultDetail } from "./ResultRow";

const ROW: ResultStatsRow = {
  brawler: toBrawler(brawlers.content.find(({ id }) => id === 16000001) as BrawlerResponse),
  tier: "S",
  tierScore: 80,
  winRate: 0.598,
  pickRate: 0.094,
  battleCount: 15_349,
  overallWinRate: 0.558,
  diff: 4,
  banRate: 0.041,
};
const show = (over: Partial<ComponentProps<typeof ResultDetail>> = {}) => renderScreen(<ResultDetail row={ROW} showBan={false} showPickRate waiting={false} {...over} />);
/** 보이는 글. 그린 차례다. */
const written = () => screen.container.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));

test("픽률은 열이 없을 때만, 밴률은 표에 있을 때만 맨 앞에 선다", async () => {
  const always = ["전체 대비", "+4.0%p", "전체 승률", "55.8%", "전투", "15,349"];
  for (const [showPickRate, showBan, first] of [
    [true, false, []],
    [true, true, ["밴률", "4.1%"]],
    [false, false, ["픽률", "9.4%"]],
    [false, true, ["픽률", "9.4%", "밴률", "4.1%"]],
  ] as const) {
    await show({ showPickRate, showBan });
    expect(written()).toEqual([...first, ...always]);
    await screen.unmount();
  }
});

test("물음표는 저마다의 설명을 연다", async () => {
  await show({ showPickRate: false, showBan: true });
  for (const [name, text] of [["픽률", METRIC_DESCRIPTION.pickRate], ["밴률", METRIC_DESCRIPTION.banRate], ["전체 대비", METRIC_DESCRIPTION.overallDiff]] as const) {
    await fireEvent.press(screen.getByRole("button", { name: `${name} 설명` }));
    expect(within(screen.getByTestId("float")).getByText(text)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  }
  expect(screen.queryAllByRole("button")).toHaveLength(3);
});

test.each([
  ["오름", 4, "+4.0%p", colors.up],
  ["내림", -2.2, "−2.2%p", colors.down],
  ["같음", 0, "±0.0%p", colors["ink-2"]],
])("전체 대비의 색: %s", async (_way, diff, text, color) => {
  const colorOf = () => StyleSheet.flatten(screen.getByText(text).props.style).color;
  await show({ row: { ...ROW, diff } });
  expect(colorOf()).toBe(color);
  await screen.unmount();
  // 다른 조건을 받는 동안에는 물러난다
  await show({ row: { ...ROW, diff }, waiting: true });
  expect(colorOf()).toBe(colors["ink-3"]);
});

test("없는 값은 기록 없음이고 0 은 값이다", async () => {
  await show({ row: { ...ROW, overallWinRate: null, diff: null, banRate: null }, showBan: true });
  expect(written()).toEqual(["밴률", "–", "전체 대비", "–", "전체 승률", "–", "전투", "15,349"]);
  expect(screen.getAllByLabelText("기록 없음")).toHaveLength(3);
  await screen.unmount();
  await show({ row: { ...ROW, overallWinRate: 0, banRate: 0 }, showBan: true });
  expect(written()).toEqual(["밴률", "0.0%", "전체 대비", "+4.0%p", "전체 승률", "0.0%", "전투", "15,349"]);
});
