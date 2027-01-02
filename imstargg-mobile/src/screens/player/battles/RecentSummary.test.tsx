import { screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet, processColor } from "react-native";
import type { RecentBattleSummary } from "@/domains/battle/summary";
import { colors, textStyles } from "~/ds/tokens";
import { renderScreen } from "../../../../tests/setup/render";
import { RecentSummary } from "./RecentSummary";

const ROLES: RecentBattleSummary["roles"] = [
  { role: "TANK", counted: 3 },
  { role: "DAMAGE_DEALER", counted: 10 },
  { role: "ASSASSIN", counted: 2 },
  { role: "MARKSMAN", counted: 3 },
  { role: "ARTILLERY", counted: 0 },
  { role: "CONTROLLER", counted: 1 },
  { role: "SUPPORT", counted: 6 },
];
const SUMMARY: RecentBattleSummary = { counted: 25, victories: 15, draws: 0, defeats: 10, winRate: 0.6, trophyChange: 84, topBrawlers: [], roles: ROLES };
const ALL_DRAWS: RecentBattleSummary = { ...SUMMARY, counted: 3, victories: 0, draws: 3, defeats: 0, winRate: null };

const show = (summary: Partial<RecentBattleSummary> = {}) => renderScreen(<RecentSummary summary={{ ...SUMMARY, ...summary }} />);
const circles = () => screen.container.queryAll(({ type }) => type === "RNSVGCircle").map(({ props }) => props);
/** 고리의 호마다 색과 길이. 길이가 없으면 온 고리다. */
const arcs = () => circles().map(({ stroke, strokeDasharray }) => ({ color: stroke.payload, dash: strokeDasharray?.map(Number) }));
const BARS = "역할별 전투 수, 탱커 3, 대미지 딜러 10, 어쌔신 2, 저격수 3, 투척수 0, 컨트롤러 1, 서포터 6";

test("무승부가 있으면 승패 사이에 적는다", async () => {
  await show({ victories: 10, draws: 5 });
  expect(screen.getByText("최근 25전투 · 10승 5무 10패 · 트로피 +84")).toBeOnTheScreen();
  expect(screen.getByRole("img", { name: "최근 25전투 승률 60%, 10승 5무 10패" })).toBeOnTheScreen();
});

test("트로피가 걸린 판이 없으면 변동을 빼고, 합이 0 이면 0 이다", async () => {
  const { unmount } = await show({ trophyChange: null });
  expect(screen.getByText("최근 25전투 · 15승 10패")).toBeOnTheScreen();
  await unmount();
  await show({ trophyChange: 0 });
  expect(screen.getByText("최근 25전투 · 15승 10패 · 트로피 0")).toBeOnTheScreen();
});

test("승의 호는 맨 위에서 승률만큼이고 나머지는 패의 색이다", async () => {
  await show();
  expect(screen.getByRole("img", { name: "최근 25전투 승률 60%, 15승 10패" })).toBeOnTheScreen();
  expect(arcs()).toEqual([
    { color: processColor(colors["defeat-arc"]), dash: undefined },
    { color: processColor(colors["win-bg"]), dash: [60, 40] },
  ]);
  // 원은 오른쪽 끝(34, 18)에서 그리기 시작한다. 돌려서 맨 위(18, 2)가 된다
  const [a, b, c, d, x, y] = circles()[1]!.matrix;
  expect(a * 34 + c * 18 + x).toBeCloseTo(18);
  expect(b * 34 + d * 18 + y).toBeCloseTo(2);
});

test("모두 무승부면 빈 고리와 '–' 다", async () => {
  await show(ALL_DRAWS);
  expect(screen.getByRole("img", { name: "최근 3전투, 0승 3무 0패" })).toBeOnTheScreen();
  expect(screen.getByText("–")).toBeOnTheScreen();
  expect(arcs()).toEqual([{ color: processColor(colors.fill), dash: undefined }]);
});

test("안 쓴 역할은 0 이고 일곱이 다 있다", async () => {
  /** 틀 안에서 차오른 높이. */
  const heights = () =>
    screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.backgroundColor === colors["ink-3"]).map(({ props }) => StyleSheet.flatten(props.style).height);
  const { unmount } = await show();
  const bars = screen.getByRole("img", { name: BARS });
  expect(bars.children).toHaveLength(7);
  expect(screen.getByText("0")).toBeOnTheScreen();
  expect(heights()).toEqual(["30%", "100%", "20%", "30%", "0%", "10%", "60%"]);
  await unmount();
  // 모르는 브롤러만 쓴 전투다
  await show({ roles: ROLES.map(({ role }) => ({ role, counted: 0 })) });
  expect(heights()).toEqual(Array(7).fill("0%"));
});

test("도넛의 글은 글자 배율을 따르지 않는다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await show();
  expect(screen.getByText("60%")).toHaveStyle({ fontSize: textStyles.mark.fontSize });
  expect(screen.getByText("역할")).toHaveStyle({ fontSize: textStyles.label.fontSize * 1.3 });
});

test("막대는 한 번에 읽힌다", async () => {
  await show();
  const [donut, bars] = screen.getAllByRole("img");
  expect(bars).toHaveAccessibleName(BARS);
  // 도넛과 막대 묶음뿐이고 안의 것에 따로 서지 않는다
  expect(screen.getAllByRole("img")).toEqual([donut, bars]);
  expect(bars!.queryAll(({ props }) => props.accessible)).toEqual([]);
});
