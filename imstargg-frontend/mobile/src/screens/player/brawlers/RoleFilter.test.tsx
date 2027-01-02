import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, Dimensions, processColor, StyleSheet } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl } from "@/domains/brawler/labels";
import type { RoleTotal } from "@/features/owned-brawlers/ownedRows";
import { colors, surfaceColors } from "~/ds/tokens";
import { renderScreen } from "../../../../tests/setup/render";
import { RoleFilter } from "./RoleFilter";

const TOTALS: readonly RoleTotal[] = [
  { role: null, battles: 1679, winRate: 0.577 },
  { role: "TANK", battles: 126, winRate: 0.524 },
  { role: "DAMAGE_DEALER", battles: 238, winRate: 0.613 },
  { role: "ASSASSIN", battles: 33, winRate: 0.455 },
  { role: "MARKSMAN", battles: 132, winRate: 0.598 },
  { role: "ARTILLERY", battles: 0, winRate: null },
  { role: "CONTROLLER", battles: 40, winRate: 0.575 },
  { role: "SUPPORT", battles: 110, winRate: 0.573 },
];
const ALL = "역할, 전체 역할, 승률 57.7%, 1,679전투";
const TANK = "역할, 탱커, 승률 52.4%, 126전투";

const onValueChange = jest.fn<void, [value: BrawlerRole | null]>();
/** 화면처럼 고른 값을 가진다. */
function Example({ start = null, busy = false }: { start?: BrawlerRole | null; busy?: boolean }) {
  const [value, choose] = useState(start);
  return (
    <RoleFilter
      totals={TOTALS}
      value={value}
      onValueChange={(next) => {
        onValueChange(next);
        choose(next);
      }}
      busy={busy}
    />
  );
}

const line = () => screen.getByRole("button");
const unfold = () => fireEvent.press(line());
const cell = (name: string) => screen.getByRole("radio", { name: new RegExp(`^${name}, `) });
type Host = ReturnType<typeof line>;
const written = (one: Host) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
/** 이 안의 글마다의 색. */
const inks = (one: Host) => one.queryAll(({ type }) => type === "Text").map(({ props }) => StyleSheet.flatten(props.style).color);
const pictures = (one: Host) => one.queryAll(({ type }) => type.includes("ExpoImage")).map(({ props }) => [props.recyclingKey, props.tintColor]);
/** 읽기 초점이 간 것. */
const focused = () =>
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => {
    const { accessibilityLabel } = (target as unknown as { props: { accessibilityLabel: string } }).props;
    return `${event} ${accessibilityLabel}`;
  });

test("접힌 줄에 고른 역할의 이름과 값이 선다", async () => {
  const { unmount } = await renderScreen(<Example />);
  expect(screen.getByRole("button", { name: ALL })).toBeCollapsed();
  expect(written(line())).toEqual(["전체 역할", "57.7%", "1,679전투"]);
  expect(inks(line())).toEqual([colors.ink, colors.ink, colors["ink-2"]]);
  expect(screen.queryByRole("radio")).toBeNull();
  await unmount();
  await renderScreen(<Example start="TANK" />);
  expect(screen.getByRole("button", { name: TANK })).toBeCollapsed();
  expect(written(line())).toEqual(["탱커", "52.4%", "126전투"]);
});

test("펼치면 전체와 일곱 역할이 정한 차례로 선다", async () => {
  await renderScreen(<Example />);
  await unfold();
  expect(line()).toBeExpanded();
  expect(screen.getByLabelText("역할")).toHaveProp("role", "radiogroup");
  // 안드로이드는 바탕이 없는 View 를 만들지 않아 역할과 이름이 사라진다
  expect(screen.getByLabelText("역할")).toHaveProp("collapsable", false);
  const cells = screen.getAllByRole("radio");
  expect(cells.map(({ props }) => props.accessibilityLabel)).toEqual([
    "전체, 승률 57.7%, 1,679전투",
    "탱커, 승률 52.4%, 126전투",
    "대미지 딜러, 승률 61.3%, 238전투",
    "어쌔신, 승률 45.5%, 33전투",
    "저격수, 승률 59.8%, 132전투",
    "투척수, 승률 기록 없음, 0전투",
    "컨트롤러, 승률 57.5%, 40전투",
    "서포터, 승률 57.3%, 110전투",
  ]);
  expect(cells.map(({ props }) => props.accessibilityState.checked)).toEqual([true, ...Array.from({ length: 7 }, () => false)]);
  expect(written(cell("탱커"))).toEqual(["탱커", "52.4%", "126전투"]);
  expect(cells.map(pictures)).toEqual(TOTALS.map(({ role }) => (role ? [[roleIconUrl(role), undefined]] : [])));
});

test("칸의 이름은 1.25배까지만 커진다", async () => {
  const size = (one: Host) => one.queryAll(({ type }) => type === "Text").map(({ props }) => StyleSheet.flatten(props.style).fontSize as number)[0]!;
  const { unmount } = await renderScreen(<Example />);
  await unfold();
  const base = size(cell("대미지 딜러"));
  await unmount();
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await renderScreen(<Example />);
  await unfold();
  expect(size(cell("대미지 딜러")) / base).toBeCloseTo(1.25);
});

test("고르면 접히고 알리고, 읽기 초점이 접힌 줄로 간다", async () => {
  await renderScreen(<Example />);
  await unfold();
  await fireEvent.press(cell("탱커"));
  expect(onValueChange.mock.calls).toEqual([["TANK"]]);
  expect(screen.getByRole("button", { name: TANK })).toBeCollapsed();
  expect(screen.queryByRole("radio")).toBeNull();
  await waitFor(() => expect(focused()).toEqual([`focus ${TANK}`]));
});

test("이미 고른 칸을 눌러도 접히고 알리지 않는다", async () => {
  await renderScreen(<Example start="TANK" />);
  await unfold();
  await fireEvent.press(cell("탱커"));
  expect(line()).toBeCollapsed();
  expect(onValueChange).not.toHaveBeenCalled();
  await waitFor(() => expect(focused()).toEqual([`focus ${TANK}`]));
});

test("다시 눌러 접으면 읽기 초점을 옮기지 않는다", async () => {
  jest.useFakeTimers();
  await renderScreen(<Example />);
  await unfold();
  await unfold();
  expect(line()).toBeCollapsed();
  await act(async () => jest.advanceTimersByTime(1000));
  expect(focused()).toEqual([]);
  jest.useRealTimers();
});

test("전투가 0 이면 '–' 이고 기록 없음으로 읽힌다", async () => {
  await renderScreen(<Example start="ARTILLERY" />);
  expect(screen.getByRole("button", { name: "역할, 투척수, 승률 기록 없음, 0전투" })).toBeOnTheScreen();
  expect(written(line())).toEqual(["투척수", "–", "0전투"]);
  await unfold();
  expect(written(cell("투척수"))).toEqual(["투척수", "–", "0전투"]);
});

test("고른 칸은 바탕이 `ink` 이고 글자와 그림이 모두 `on-ink` 다", async () => {
  await renderScreen(<Example start="TANK" />);
  await unfold();
  const [checked, resting] = [cell("탱커"), cell("저격수")];
  const face = (one: Host) => StyleSheet.flatten((one.children[0] as Host).props.style).backgroundColor;
  expect(face(checked)).toBe(colors.ink);
  expect(inks(checked)).toEqual([colors["on-ink"], colors["on-ink"], colors["on-ink"]]);
  expect(pictures(checked)).toEqual([[roleIconUrl("TANK"), processColor(colors["on-ink"])]]);
  expect(face(resting)).toBe(surfaceColors.canvas["control-bg"]);
  expect(inks(resting)).toEqual([colors["ink-2"], colors.ink, colors["ink-3"]]);
});

describe("다른 시즌을 받는 동안", () => {
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  test("기다림은 150ms 전에 보이지 않는다", async () => {
    await renderScreen(<Example busy />);
    await wait(149);
    expect(inks(line())).toEqual([colors.ink, colors.ink, colors["ink-2"]]);
    await wait(1);
    expect(inks(line())).toEqual([colors.ink, colors["ink-3"], colors["ink-3"]]);
  });

  test("고른 칸은 기다리는 동안에도 `on-ink` 다", async () => {
    await renderScreen(<Example start="TANK" busy />);
    await unfold();
    await wait(150);
    expect(inks(cell("탱커"))).toEqual([colors["on-ink"], colors["on-ink"], colors["on-ink"]]);
    expect(inks(cell("저격수"))).toEqual([colors["ink-2"], colors["ink-3"], colors["ink-3"]]);
  });
});
