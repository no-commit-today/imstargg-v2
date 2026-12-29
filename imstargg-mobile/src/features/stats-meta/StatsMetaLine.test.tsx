import { act, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { colors, textStyles } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { StatsMetaLine, WaitingStatsMetaLine } from "./StatsMetaLine";

const NOW = Date.parse("2026-12-30T09:00:00Z");
const MINUTE = 60_000;

beforeEach(() => void jest.useFakeTimers({ now: NOW }));
afterEach(() => void jest.useRealTimers());

const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

test("가운뎃점 없이 읽고 30초마다 시각이 바뀐다", async () => {
  await renderScreen(<StatsMetaLine battles={1_284_302} lastBattleAt={new Date(NOW - 2 * MINUTE - 40_000).toISOString()} />);
  const line = screen.getByText(/전투/);
  expect(line).toHaveTextContent("1,284,302전투 · 최근 업데이트: 2분 전");
  expect(line).toHaveAccessibleName("1,284,302전투, 최근 업데이트: 2분 전");
  await pass(30_000);
  expect(line).toHaveTextContent("1,284,302전투 · 최근 업데이트: 3분 전");
  expect(line).toHaveAccessibleName("1,284,302전투, 최근 업데이트: 3분 전");
});

test("시각을 모르면 가운뎃점 없이 전투 수만 보인다", async () => {
  await renderScreen(<StatsMetaLine battles={1_284_302} lastBattleAt={null} />);
  const line = screen.getByText(/전투/);
  expect(line).toHaveTextContent("1,284,302전투");
  expect(line).toHaveAccessibleName("1,284,302전투");
});

describe("기다리는 동안", () => {
  const block = () => {
    const [found] = screen.container.queryAll(({ props }) => props["aria-hidden"] === true);
    return { block: StyleSheet.flatten(found!.props.style), frame: StyleSheet.flatten(found!.parent!.props.style) };
  };

  test("글자를 키워도 덩어리의 자리는 글 한 줄과 높이가 같다", async () => {
    Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
    await renderScreen(<WaitingStatsMetaLine width={208} />);
    const { block: bar, frame } = block();
    expect(bar.width).toBe(208);
    expect(Number(bar.height) + Number(frame.paddingVertical) * 2).toBeCloseTo(textStyles.caption.lineHeight * 1.3);
  });

  test("보이던 값을 다시 받을 때는 바로 보인다", async () => {
    const view = await renderScreen(<WaitingStatsMetaLine width={180} />);
    expect(block().block.backgroundColor).toBeUndefined();
    await view.unmount();
    await renderScreen(<WaitingStatsMetaLine width={180} now />);
    expect(block().block.backgroundColor).toBe(colors.line);
  });
});
