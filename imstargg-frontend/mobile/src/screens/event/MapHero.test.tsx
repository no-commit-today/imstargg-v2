import colt from "@fixtures/brawlers/16000001.json";
import { fireEvent, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { Dimensions, processColor, StyleSheet } from "react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import { colors, modeColors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { MapHero, type HeroStats } from "./MapHero";
import type { ShownEvent } from "./useEvent";

const HOUR = 3_600_000;
const EVENT: ShownEvent["event"] = {
  id: 15001330,
  mapName: "인기 급증",
  mapImageUrl: "https://cdn.test/map.webp",
  mode: { id: 5, name: "브롤볼", iconImageUrl: "https://cdn.test/mode.webp", resultType: "RESULT", colorKey: "brawl-ball" },
};
const after = (ms: number) => new Date(Date.now() + ms).toISOString();
const shownOf = (change: Partial<ShownEvent> = {}): ShownEvent => ({ event: EVENT, endTime: after(8.5 * HOUR), ranked: true, ...change });

const COLT = toBrawler(colt.brawler as BrawlerResponse);
const rowOf = (id: number, name: string, diff: number): ResultStatsRow => ({
  brawler: { ...COLT, id, name },
  tier: "S",
  tierScore: 90,
  winRate: 0.6,
  pickRate: 0.05,
  battleCount: 1_200,
  overallWinRate: 0.5,
  diff,
  banRate: null,
});
const BEST = [rowOf(1, "앰버", 12.4), rowOf(2, "빈스", 4.4), rowOf(3, "다이너마이크", 4)];
const STATS: HeroStats = { battles: 290_962, lastBattleAt: after(-2.2 * HOUR), best: BEST };

const onPressBrawler = jest.fn<void, [id: number]>();
type Props = ComponentProps<typeof MapHero>;
const show = (change: Partial<Props> = {}) => renderScreen(<MapHero shown={shownOf()} tracked stats={STATS} withBest onPressBrawler={onPressBrawler} {...change} />);
const resize = (width: number, fontScale = 1) => Dimensions.set({ window: { ...Dimensions.get("window"), width, fontScale } });

const TITLE = "평소보다 승률이 높은 브롤러";
const headings = () => screen.queryAllByRole("heading").map(({ props }) => props.children);
const has = (text: string) => screen.queryByText(text) !== null;
const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style);
/** 모드의 색 면. */
const tone = () => screen.container.queryAll(({ type }) => String(type).includes("RNSVGPath"))[0]!.props.fill.payload;

test("맵과 이름, 전투 수, 셋을 차례로 읽는다", async () => {
  await show();
  expect(headings()).toEqual(["인기 급증", TITLE]);
  // 그림은 맵만 읽는다
  expect(screen.getAllByRole("img").map(({ props }) => props["aria-label"] ?? props.accessibilityLabel)).toEqual(["인기 급증 맵"]);
  expect(["8시간 남음", "브롤볼", "현재 진행 중", "경쟁전 맵"].map(has)).toEqual([true, true, true, true]);
  expect(screen.getByLabelText("290,962전투, 최근 업데이트: 2시간 전")).toBeOnTheScreen();
  const links = screen.getAllByRole("link");
  expect(links.map(({ props }) => props.accessibilityLabel)).toEqual(["앰버, 전체 대비 +12.4%p", "빈스, 전체 대비 +4.4%p", "다이너마이크, 전체 대비 +4.0%p"]);
  await fireEvent.press(links[1]!);
  expect(onPressBrawler.mock.calls).toEqual([[2]]);
});

test.each([
  ["전투 수를 모르면 시각만", { battles: null }, "최근 업데이트: 2시간 전"],
  ["시각을 모르면 전투 수만", { lastBattleAt: null }, "290,962전투"],
])("%s 있다", async (_when, change, label) => {
  await show({ stats: { ...STATS, ...change } });
  expect(screen.getByLabelText(label)).toBeOnTheScreen();
  expect(screen.queryByText(/·/)).toBeNull();
});

test("오른 브롤러가 없거나 순위형이면 셋의 자리가 없다", async () => {
  for (const props of [{ stats: { ...STATS, best: [] } }, { stats: null }, { stats: { ...STATS, best: [] }, withBest: false }, { stats: "waiting", withBest: false }] as const) {
    await show(props);
    expect(headings()).toEqual(["인기 급증"]);
    await screen.unmount();
  }
  await show({ stats: "waiting" });
  expect(headings()).toEqual(["인기 급증", TITLE]);
  expect(screen.queryAllByRole("link")).toEqual([]);
});

test("모으지 않는 모드와 지난 맵에는 상태 칩이 없다", async () => {
  const chips = () => ["8시간 남음", "현재 진행 중", "경쟁전 맵"].map(has);
  await show({ tracked: false, stats: null });
  expect(chips()).toEqual([true, false, false]);
  await screen.unmount();
  await show({ shown: shownOf({ endTime: null, ranked: false }) });
  expect(chips()).toEqual([false, false, false]);
  await screen.unmount();
  // 끝난 것은 로테이션에 남아 있어도 진행 중이 아니다
  await show({ shown: shownOf({ endTime: after(-1_000) }) });
  expect(chips()).toEqual([false, false, true]);
});

test("색 면은 모드의 색이고, 색이 없는 모드는 회색, 모르는 이벤트는 덩어리의 색이다", async () => {
  await show();
  expect(tone()).toBe(processColor(modeColors["brawl-ball"].bg));
  await screen.unmount();
  await show({ shown: shownOf({ event: { ...EVENT, mode: { ...EVENT.mode!, colorKey: null } } }) });
  expect(tone()).toBe(processColor(modeColors.other.bg));
  await screen.unmount();
  await show({ shown: undefined, stats: "waiting", withBest: false });
  expect(tone()).toBe(processColor(colors.line));
  expect(screen.getByTestId("map-hero")).toBeBusy();
  expect(headings()).toEqual([]);
});

test("차이는 줄이거나 자르지 않고, 칸에 드는 만큼만 커진다", async () => {
  // 셋의 칸은 폭 412 에서 73.3, 360 에서 56, 320 에서 42.7 이다
  for (const [width, scale, size] of [[412, 1.3, 15.6], [360, 1.3, (12 * 56) / 53], [320, 1.3, 12]] as const) {
    resize(width, scale);
    await show();
    for (const text of ["+12.4%p", "앰버"]) expect(styleOf(text).fontSize).toBeCloseTo(size);
    expect(screen.getByText("+12.4%p").props.numberOfLines).toBeUndefined();
    expect(screen.getByText("앰버").props.numberOfLines).toBe(1);
    await screen.unmount();
  }
});
