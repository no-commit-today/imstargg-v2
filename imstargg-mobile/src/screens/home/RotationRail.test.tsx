import { act, fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { BattleEventMode, RotationEvent } from "@/domains/event/model";
import { modeColors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { RotationRail } from "./RotationRail";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const NOW = Date.parse("2026-12-29T09:00:00Z");
const MINUTE = 60_000;
beforeEach(() => void jest.useFakeTimers({ now: NOW }));
afterEach(() => void jest.useRealTimers());

const GEM_GRAB: BattleEventMode = { id: 0, name: "젬그랩", iconImageUrl: "https://cdn.test/0.webp", resultType: "RESULT", colorKey: "gem-grab" };
const rotationOf = (id: number, mapName: string, minutes: number, mode: BattleEventMode | null = GEM_GRAB): RotationEvent => ({
  event: { id, mode, mapName, mapImageUrl: null },
  startTime: new Date(NOW - MINUTE).toISOString(),
  endTime: new Date(NOW + minutes * MINUTE).toISOString(),
});
const FIVE = [
  rotationOf(1, "역전", 240, { ...GEM_GRAB, name: "바스켓 브롤", colorKey: null }),
  rotationOf(2, "암석 광산", 48),
  rotationOf(3, "인기 급증", 480),
  rotationOf(4, "캐빈 피버", 600),
  rotationOf(5, "플라잉 판타지", 1500),
];

const cards = () => screen.getAllByRole("link");
const names = () => cards().map(({ props }) => props.accessibilityLabel);
/** 두 칸씩 놓은 자리. 카드가 없는 빈 칸도 센다. */
const cells = () => cards()[0]!.parent!.parent!.children;

test("받은 차례대로 한 문장씩 읽히고, 누르면 그 이벤트로 간다", async () => {
  await renderScreen(<RotationRail rotation={FIVE} />);
  expect(names()).toEqual([
    "역전, 바스켓 브롤, 4시간 남음",
    "암석 광산, 젬그랩, 48분 남음",
    "인기 급증, 젬그랩, 8시간 남음",
    "캐빈 피버, 젬그랩, 10시간 남음",
    "플라잉 판타지, 젬그랩, 1일 남음",
  ]);
  await fireEvent.press(cards()[1]!);
  expect(mockNavigate.mock.calls).toEqual([["/events/2"]]);
});

test("넷까지는 줄이 없고 다섯부터 한 줄이다", async () => {
  await renderScreen(<RotationRail rotation={FIVE.slice(0, 4)} />);
  expect(screen.queryByTestId("rail")).toBeNull();
  expect(cells()).toHaveLength(4);
  await renderScreen(<RotationRail rotation={FIVE} />);
  expect(screen.getByTestId("rail")).toBeOnTheScreen();
});

test("셋이면 넷째 칸을 비워 둔다", async () => {
  await renderScreen(<RotationRail rotation={FIVE.slice(0, 3)} />);
  expect(cards()).toHaveLength(3);
  expect(cells()).toHaveLength(4);
});

test("끝난 이벤트는 모드 이름만 보이고 '남음' 도 '종료' 도 없다", async () => {
  await renderScreen(<RotationRail rotation={[rotationOf(1, "암석 광산", 0)]} />);
  expect(names()).toEqual(["암석 광산, 젬그랩"]);
  expect(screen.getByText("젬그랩")).toBeOnTheScreen();
  expect(screen.queryByText(/남음|종료/)).toBeNull();
});

test("모드가 없으면 이름은 '이벤트' 이고 칸은 회색이다", async () => {
  await renderScreen(<RotationRail rotation={[rotationOf(1, "역전", 240, null)]} />);
  expect(names()).toEqual(["역전, 이벤트, 4시간 남음"]);
  const painted = cards()[0]!.queryAll(({ props }) => StyleSheet.flatten(props.style)?.backgroundColor === modeColors.other.bg);
  expect(painted).toHaveLength(1);
});

test("30초가 지나면 남은 시간이 바뀐다", async () => {
  await renderScreen(<RotationRail rotation={[rotationOf(1, "암석 광산", 48)]} />);
  expect(screen.getByText("48분 남음")).toBeOnTheScreen();
  await act(async () => void jest.advanceTimersByTime(30_000));
  expect(screen.getByText("47분 남음")).toBeOnTheScreen();
  expect(names()).toEqual(["암석 광산, 젬그랩, 47분 남음"]);
});
