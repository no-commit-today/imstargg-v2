import { act, fireEvent, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import type { BattleEventMode, RotationEvent } from "@/domains/event/model";
import { modeColors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { RotationRail } from "./RotationRail";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

// 두 설정은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const heard = jest.mocked(AccessibilityInfo.addEventListener).mock.calls;
const switchOf = (changed: string) => {
  const [, listener] = heard.find(([event]) => event === changed)!;
  return (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));
};
const [reduceMotion, turnReader] = [switchOf("reduceMotionChanged"), switchOf("screenReaderChanged")];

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

/** 읽히는 카드. */
const cards = () => screen.getAllByRole("link");
/** 읽히지 않는 둘째 벌까지. */
const allCards = () => screen.getAllByRole("link", { includeHiddenElements: true });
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

test("다섯부터 두 벌이고 둘째 벌은 읽히지 않지만 눌러서 갈 수 있다", async () => {
  await renderScreen(<RotationRail rotation={FIVE} />);
  expect(cards()).toHaveLength(5);
  expect(allCards()).toHaveLength(10);
  expect(allCards().slice(5).map(({ props }) => props.accessibilityLabel)).toEqual(names());
  await fireEvent.press(allCards()[7]!);
  expect(mockNavigate.mock.calls).toEqual([["/events/3"]]);
});

test("넷이면 흐르지 않는다", async () => {
  await renderScreen(<RotationRail rotation={FIVE.slice(0, 4)} />);
  expect(screen.queryByTestId("rail-line")).toBeNull();
  expect(allCards()).toHaveLength(4);
});

for (const [name, turn] of [["움직임 줄이기를", reduceMotion], ["화면 읽기 도구를", turnReader]] as const) {
  test(`${name} 켜면 한 벌의 가로 목록이고, 끄면 다시 흐르는 줄이다`, async () => {
    const { container } = await renderScreen(<RotationRail rotation={FIVE} />);
    const lists = () => container.queryAll(({ type }) => type === "RCTScrollView");
    expect(screen.getByTestId("rail-line")).toBeOnTheScreen();
    expect(lists()).toHaveLength(0);
    await turn(true);
    expect(screen.queryByTestId("rail-line")).toBeNull();
    expect(lists()).toHaveLength(1);
    expect(allCards()).toHaveLength(5);
    await turn(false);
    expect(screen.getByTestId("rail-line")).toBeOnTheScreen();
    expect(allCards()).toHaveLength(10);
  });
}

test("손을 받는 View 는 움직이지 않고 접히지 않는다", async () => {
  await renderScreen(<RotationRail rotation={FIVE} />);
  const rail = screen.getByTestId("rail");
  expect(StyleSheet.flatten(rail.props.style).transform).toBeUndefined();
  expect(rail.props.jestAnimatedStyle).toBeUndefined();
  expect(rail.props.collapsable).toBe(false);
  // 움직이는 것은 그 안의 줄이다
  expect(screen.getByTestId("rail-line").props.jestAnimatedStyle.value.transform).toEqual([{ translateX: 16 }]);
});

test("0.5초 넘게 누른 것은 누른 것이 아니다", async () => {
  await renderScreen(<RotationRail rotation={FIVE} />);
  await userEvent.longPress(cards()[1]!, { duration: 600 });
  expect(mockNavigate).not.toHaveBeenCalled();
  await userEvent.longPress(cards()[1]!, { duration: 400 });
  expect(mockNavigate.mock.calls).toEqual([["/events/2"]]);
});

test("맵 이름의 폭은 한 줄일 때만 정해 둔다. 두 칸씩이면 칸이 정한다", async () => {
  const widthOf = (name: string) => StyleSheet.flatten(screen.getByText(name).props.style).maxWidth;
  await renderScreen(<RotationRail rotation={FIVE.slice(0, 4)} />);
  expect(widthOf("역전")).toBeUndefined();
  await reduceMotion(true);
  await renderScreen(<RotationRail rotation={FIVE} />);
  expect(widthOf("역전")).toBe(128);
  await reduceMotion(false);
  expect(widthOf("역전")).toBe(128);
});
