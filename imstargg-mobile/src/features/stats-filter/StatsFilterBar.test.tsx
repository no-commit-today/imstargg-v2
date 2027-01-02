import { fireEvent, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import { STATS_TIER_RANGES } from "@/domains/statistics/ranges";
import { Select } from "~/ds/Select";
import { renderScreen } from "../../../tests/setup/render";
import { StatsFilterBar } from "./StatsFilterBar";

const PATCHES = [
  { patchDate: "2026-11-11", lastBattleAt: "2026-12-01T00:00:00Z" },
  { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T00:00:00Z" },
];

const onTierRangeChange = jest.fn();
const onPatchDateChange = jest.fn();
const open = (props: Partial<ComponentProps<typeof StatsFilterBar>> = {}) =>
  renderScreen(
    <StatsFilterBar
      tierRange="TROPHY_1000_PLUS"
      onTierRangeChange={onTierRangeChange}
      patches={PATCHES}
      patchDate="2026-11-11"
      onPatchDateChange={onPatchDateChange}
      {...props}
    />,
  );

const names = () => screen.getAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const rows = () => screen.getAllByRole("radio");
/** 덩어리의 폭 · 높이 · 모서리. */
const blocks = () =>
  screen.container
    .queryAll(({ type, props }) => type === "View" && props["aria-hidden"] === true)
    .map(({ props }) => StyleSheet.flatten(props.style))
    .map(({ width, height, borderRadius }) => [width, height, borderRadius]);

test("차례는 티어 구간 · 사이에 끼운 것 · 패치다", async () => {
  await open({ children: <Select label="역할" value="all" options={[{ value: "all", label: "전체 역할" }]} onValueChange={jest.fn()} /> });
  expect(names()).toEqual(["티어 구간, 트로피 1,000+", "역할, 전체 역할", "패치, 11월 11일 패치"]);
});

test("고른 티어 구간과 패치를 알린다", async () => {
  await open();
  await fireEvent.press(screen.getByRole("combobox", { name: /^티어 구간/ }));
  await fireEvent.press(screen.getByRole("radio", { name: "신화+" }));
  expect(onTierRangeChange.mock.calls).toEqual([["RANKED_MYTHIC_PLUS"]]);
  await fireEvent.press(screen.getByRole("combobox", { name: /^패치/ }));
  await fireEvent.press(screen.getByRole("radio", { name: "11월 3일 패치" }));
  expect(onPatchDateChange.mock.calls).toEqual([["2026-11-03"]]);
});

test("패치 목록이 오기 전에는 덩어리이고, 비었으면 자리가 없다", async () => {
  const waiting = await open({ patches: undefined, patchDate: null });
  expect(names()).toEqual(["티어 구간, 트로피 1,000+"]);
  expect(blocks()).toEqual([[108, 36, 12]]);
  await waiting.unmount();

  for (const patchDate of [null, "2026-11-11"]) {
    const empty = await open({ patches: [], patchDate });
    expect(names()).toEqual(["티어 구간, 트로피 1,000+"]);
    expect(blocks()).toEqual([]);
    await empty.unmount();
  }
});

test("티어 구간마다 그림이 있다", async () => {
  await open();
  await fireEvent.press(screen.getByRole("combobox", { name: /^티어 구간/ }));
  expect(rows()).toHaveLength(STATS_TIER_RANGES.length);
  for (const row of rows()) expect(row.queryAll(({ type }) => String(type).includes("ExpoImage"))).toHaveLength(1);
});
