import brawlers from "@fixtures/brawlers.json";
import { fireEvent, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { colors, textStyles } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { KeyCard, type KeyState } from "./KeyCard";

const ROW: BrawlerStatsRow = {
  brawler: toBrawler(brawlers.content.find(({ id }) => id === 16000001) as BrawlerResponse),
  tier: "B",
  tierScore: 46,
  winRate: 0.462,
  pickRate: 0.2303,
  starPlayerRate: 0.1529,
  battleCount: 2_851_681,
  banRate: null,
};
const RANKED: BrawlerStatsRow = { ...ROW, banRate: 0 };

const twoHoursAgo = new Date(Date.now() - 130 * 60_000).toISOString();
const show = (state: KeyState, ranked = false) => renderScreen(<KeyCard state={state} ranked={ranked} lastBattleAt={twoHoursAgo} />);
const card = () => screen.getByTestId("key-card");
/** 줄마다 늘어선 칸의 이름. */
const cells = () => {
  const names = screen.queryAllByText(/^(티어|승률|픽률|밴률)$/);
  // 이름 → 이름과 물음표 → 칸 → 줄
  const lineOf = (name: (typeof names)[number]) => name.parent!.parent!.parent;
  return [...new Set(names.map(lineOf))].map((line) => names.filter((name) => lineOf(name) === line).map(({ props }) => props.children));
};
const blocks = () => card().queryAll(({ type, props, children }) => type === "View" && !children.length && props["aria-hidden"] === true).map(({ props }) => StyleSheet.flatten(props.style));

test("전투 수와 최근 업데이트 아래에 티어 · 승률 · 픽률이 선다", async () => {
  await show({ type: "ok", row: ROW });
  expect(card()).toHaveTextContent(/^2,851,681전투 · 최근 업데이트: 2시간 전/);
  expect(cells()).toEqual([["티어", "승률", "픽률"]]);
  expect(screen.getByRole("img", { name: "티어 B" })).toBeOnTheScreen();
  for (const text of ["46점", "46.2%", "23.0%"]) expect(screen.getByText(text)).toBeOnTheScreen();
  expect(card()).not.toBeBusy();
  await fireEvent.press(screen.getByRole("button", { name: "픽률 설명" }));
  expect(screen.getByText("전투 100판에 이 브롤러가 나온 횟수예요.")).toBeOnTheScreen();
});

test("밴률은 값이 있을 때만 있고 0 도 값이다", async () => {
  await show({ type: "ok", row: RANKED }, true);
  expect(cells()).toEqual([["티어", "승률"], ["픽률", "밴률"]]);
  expect(screen.getByText("0.0%")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "밴률 설명" })).toBeOnTheScreen();
  await screen.unmount();
  await show({ type: "ok", row: ROW }, true);
  expect(cells()).toEqual([["티어", "승률", "픽률"]]);
});

test("경쟁전 구간은 받는 동안에도 칸이 넷이다", async () => {
  await show({ type: "loading", now: false }, true);
  expect(cells()).toEqual([["티어", "승률"], ["픽률", "밴률"]]);
  expect(blocks().map(({ width }) => width)).toEqual([180, 70, 70, 70, 70]);
  expect(card()).toBeBusy();
  await screen.unmount();
  await show({ type: "loading", now: false });
  expect(cells()).toEqual([["티어", "승률", "픽률"]]);
});

test("보이던 값을 다시 받을 때만 바로 덩어리다", async () => {
  await show({ type: "loading", now: false });
  expect(blocks().map(({ backgroundColor }) => backgroundColor)).toEqual([undefined, undefined, undefined, undefined]);
  await screen.unmount();
  await show({ type: "loading", now: true });
  expect(blocks().map(({ backgroundColor }) => backgroundColor)).toEqual([colors.line, colors.line, colors.line, colors.line]);
});

test.each([
  [{ type: "insufficient" }, "데이터가 부족해요"],
  [{ type: "preparing" }, "통계를 준비하고 있어요"],
  [{ type: "error", retrying: false, onRetry: jest.fn() }, "통계를 불러오지 못했어요"],
  [{ type: "offline", retrying: false, onRetry: jest.fn() }, "인터넷에 연결되지 않았어요"],
] as const satisfies readonly (readonly [KeyState, string])[])("값이 없으면 한 줄로 알리고 다시 받을 수 있는 것에만 버튼이 있다: %j", async (state, text) => {
  await show(state);
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(cells()).toEqual([]);
  expect(screen.queryByText(/전투/)).toBeNull();
  const again = screen.queryByRole("button", { name: "다시 시도" });
  if (!("onRetry" in state)) return expect(again).toBeNull();
  await fireEvent.press(again!);
  expect(state.onRetry).toHaveBeenCalledTimes(1);
});

test("다시 받는 동안 문구가 남고 버튼이 돈다", async () => {
  await show({ type: "error", retrying: true, onRetry: jest.fn() });
  expect(screen.getByText("통계를 불러오지 못했어요")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
});

test("한 줄로 알려도 칸 셋이 선 카드와 높이가 같다", async () => {
  // 위아래 여백 24 와 사이 10 에 글 세 줄(16 · 16 · 28)이다
  for (const [fontScale, height] of [[1, 94], [1.3, 112]] as const) {
    Dimensions.set({ window: { ...Dimensions.get("window"), fontScale } });
    await show({ type: "insufficient" });
    expect(StyleSheet.flatten(card().props.style).minHeight).toBeCloseTo(height);
    await screen.unmount();
  }
});

test("좁은 화면에서도 승률이 한 줄에 들 만큼만 커진다", async () => {
  // '46.2%' 는 1배에서 70.15 다. 조금이라도 넓으면 % 가 다음 줄로 꺾인다
  for (const [width, cell] of [[320, 82.67], [345, 91], [360, 96]] as const) {
    Dimensions.set({ window: { ...Dimensions.get("window"), width, fontScale: 1.3 } });
    await show({ type: "ok", row: ROW });
    const scale = Number(StyleSheet.flatten(screen.getByText("46.2%").props.style).fontSize) / textStyles["metric-md"].fontSize;
    expect(70.15 * scale).toBeLessThan(cell);
    expect(scale).toBeGreaterThan(width === 360 ? 1.29 : 1.1);
    await screen.unmount();
  }
});
