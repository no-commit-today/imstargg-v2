import { screen, userEvent } from "@testing-library/react-native";
import type { ModeBattleSummaries, ModeBattleSummary } from "@/domains/battle/summary";
import { renderScreen } from "../../../../tests/setup/render";
import { ModeWinRates } from "./ModeWinRates";

const HEIST: ModeBattleSummary = { key: "2", name: "하이스트", colorKey: "heist", iconUrl: null, counted: 6, victories: 4, draws: 0, defeats: 2, winRate: 4 / 6 };
const ALL_DRAWS: ModeBattleSummary = { ...HEIST, key: "0", name: "젬그랩", colorKey: "gem-grab", counted: 2, victories: 0, draws: 2, defeats: 0, winRate: null };

const head = () => screen.getByRole("button", { name: "모드별 승률" });
const showOpen = async (summary: ModeBattleSummaries) => {
  const view = await renderScreen(<ModeWinRates summary={summary} />);
  await userEvent.press(head());
  return view;
};

test("처음에는 접혀 있다", async () => {
  await renderScreen(<ModeWinRates summary={{ modes: [HEIST], rest: null }} />);
  expect(head()).toBeCollapsed();
  expect(screen.queryByText("하이스트")).toBeNull();
  await userEvent.press(head());
  expect(head()).toBeExpanded();
  expect(screen.getByLabelText("하이스트, 6전투, 승률 67%")).toHaveProp("accessible", true);
  // 줄은 갈 곳이 없다
  expect(screen.queryByRole("link")).toBeNull();
});

test("다섯 밖의 모드는 한 줄로 모으고, 없으면 그 줄이 없다", async () => {
  const { unmount } = await showOpen({ modes: [HEIST], rest: { modes: 3, counted: 4 } });
  expect(screen.getByText("그 외 3개 모드 · 4전투")).toBeOnTheScreen();
  await unmount();
  await showOpen({ modes: [HEIST], rest: null });
  expect(screen.getByText("하이스트")).toBeOnTheScreen();
  expect(screen.queryByText(/^그 외/)).toBeNull();
});

test("모두 무승부인 모드는 '–' 다", async () => {
  await showOpen({ modes: [HEIST, ALL_DRAWS], rest: null });
  expect(screen.getByText("67%")).toBeOnTheScreen();
  expect(screen.getByText("–")).toBeOnTheScreen();
  expect(screen.getByLabelText("젬그랩, 2전투, 승률 없음")).toBeOnTheScreen();
});

test("넓은 화면에서도 이름과 승률이 벌어지지 않게 줄은 480 에서 멈춘다", async () => {
  await showOpen({ modes: [HEIST], rest: null });
  expect(screen.getByLabelText(/^하이스트/).parent).toHaveStyle({ maxWidth: 480 });
});
