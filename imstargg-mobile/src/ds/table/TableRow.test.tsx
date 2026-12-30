import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef, useState } from "react";
import { AccessibilityInfo, Dimensions, Pressable, StyleSheet, type HostInstance } from "react-native";
import { Chip } from "~/ds/Chip";
import { FontScaleProvider } from "~/ds/fontScale";
import { moveReader } from "~/ds/moveReader";
import { Surface } from "~/ds/Surface";
import { TierBadge } from "~/ds/TierBadge";
import { colors, motion, surfaceColors, tierColors } from "~/ds/tokens";
import { NameCell, NoValue, NumberCell } from "./cells";
import { RATE_WIDTH, type TableColumn } from "./columns";
import { DetailList } from "./DetailList";
import { TableRow } from "./TableRow";
import { useExpandedRows } from "./useExpandedRows";

type Key = "name" | "tier" | "winRate" | "pickRate" | "toggle";

const COLUMNS: readonly TableColumn<Key>[] = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "tier", title: "티어", width: 44, align: "center" },
  { key: "winRate", title: "승률", width: RATE_WIDTH },
  { key: "pickRate", title: "픽률", width: RATE_WIDTH },
  { key: "toggle", title: "", width: 44 },
];
const CELLS = {
  name: <NameCell name="콜트" sub="대미지 딜러" />,
  tier: <TierBadge tier="S" />,
  winRate: <NumberCell strong>55.8%</NumberCell>,
  pickRate: <NoValue />,
};
const LABEL = "콜트, 티어 S, 승률 55.8%";
const DETAIL = <DetailList items={[{ term: "전투", value: "120,640" }]} />;
const expand = { open: true, label: "콜트 더 보기", onToggle: jest.fn(), detail: DETAIL };

const row = () => screen.getByRole("link", { name: LABEL });
const toggle = () => screen.getByRole("button", { name: "콜트 더 보기" });
const cell = (text: string) => screen.getByText(text, { includeHiddenElements: true });
const hold = (target: Parameters<typeof fireEvent>[0]) => fireEvent(target, "responderGrant", { persist: () => undefined, nativeEvent: {} });

test("줄은 한 문장으로 읽히고 칸의 글자는 따로 읽히지 않는다", async () => {
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} />);
  expect(row()).toBeOnTheScreen();
  for (const text of ["콜트", "대미지 딜러", "55.8%", "–"]) {
    expect(cell(text)).toBeOnTheScreen();
    expect(screen.queryByText(text)).toBeNull();
  }
  expect(screen.queryByRole("img", { name: "티어 S" })).toBeNull();
  // 칸이 누름을 받으면 덮는 면이 눌리지 않는다. 안드로이드는 자리만 잡는 View 를 만들지 않는다
  expect(cell("–").parent).toHaveStyle({ pointerEvents: "none" });
  expect(cell("–").parent).toHaveProp("collapsable", false);
});

test("펼침 단추와 줄이 따로 눌린다", async () => {
  const onPress = jest.fn();
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={onPress} expand={expand} />);
  await fireEvent.press(toggle());
  expect(expand.onToggle).toHaveBeenCalledTimes(1);
  expect(onPress).not.toHaveBeenCalled();
  await fireEvent.press(row());
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(expand.onToggle).toHaveBeenCalledTimes(1);
  // 줄을 덮는 면의 안에 있으면 읽기 도구가 단추를 고르지 못한다
  expect(row().children).toHaveLength(0);
});

test("펼치면 숨은 값이 읽히고, 접으면 없다", async () => {
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} expand={expand} />);
  expect(toggle()).toBeExpanded();
  expect(screen.getByText("120,640")).toBeOnTheScreen();
  await screen.rerender(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} expand={{ ...expand, open: false }} />);
  expect(toggle()).toBeCollapsed();
  expect(screen.queryByText("120,640")).toBeNull();
});

test("펼치면 화살표가 반 바퀴 돌고 내용이 내려오며 나타난다", async () => {
  jest.useFakeTimers();
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  const animated = (node: ReturnType<typeof toggle>) => node.props.jestAnimatedStyle?.value ?? {};
  const line = (open: boolean) => <TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} expand={{ ...expand, open }} />;
  await render(line(false));
  await wait(motion.state * 2);
  await screen.rerender(line(true));
  const detail = () => animated(screen.getByTestId("row-detail").children[0] as ReturnType<typeof toggle>);
  expect(detail().opacity).toBe(0);
  await wait(motion.reveal * 2);
  expect(detail().opacity).toBe(1);
  expect(animated(toggle().queryAll(({ props }) => props.jestAnimatedStyle)[0]!).transform).toEqual([{ rotate: "180deg" }]);
  jest.useRealTimers();
});

test("펼칠 것이 없는 줄은 펼침 칸을 비운다", async () => {
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(cell("–").parent!.parent!.children.at(-1)).toHaveStyle({ width: 44 });
});

test("펼친 줄은 떼었다 붙여도 펼쳐져 있다", async () => {
  function Screen() {
    const { expanded, toggle: onToggle } = useExpandedRows();
    const [near, setNear] = useState(true);
    return (
      <>
        <Pressable role="button" aria-label="밀기" onPress={() => setNear(!near)} />
        {near ? (
          <TableRow
            columns={COLUMNS}
            cells={CELLS}
            label={LABEL}
            onPress={jest.fn()}
            expand={{ ...expand, open: expanded.has("16000001"), onToggle: () => onToggle("16000001") }}
          />
        ) : null}
      </>
    );
  }
  await render(<Screen />);
  await fireEvent.press(toggle());
  expect(toggle()).toBeExpanded();
  await fireEvent.press(screen.getByRole("button", { name: "밀기" }));
  expect(screen.queryByRole("link")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "밀기" }));
  expect(toggle()).toBeExpanded();
  expect(screen.getByText("120,640")).toBeOnTheScreen();
});

test("`onPress` 가 없는 줄에서는 칸 안의 버튼이 눌리고 읽힌다", async () => {
  const onPress = jest.fn();
  const members = <Pressable role="link" aria-label="빈스" onPress={onPress} />;
  await render(<TableRow columns={COLUMNS} cells={{ ...CELLS, name: members }} />);
  await fireEvent.press(screen.getByRole("link", { name: "빈스" }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.getByText("55.8%")).toBeOnTheScreen();
  expect(screen.getByRole("img", { name: "티어 S" })).toBeOnTheScreen();
});

test("`ref` 는 줄을 덮는 면에 닿고, 읽기 초점이 그 줄로 간다", async () => {
  jest.useFakeTimers();
  const target = createRef<HostInstance>();
  await render(<TableRow ref={target} columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} expand={expand} />);
  moveReader(target);
  const sent = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls;
  expect(sent).toHaveLength(0);
  jest.runOnlyPendingTimers();
  expect(sent).toEqual([[expect.objectContaining({ props: expect.objectContaining({ accessibilityLabel: LABEL }) }), "focus"]]);
  jest.useRealTimers();
});

test("`dim` 이면 이름과 숫자가 `ink-3` 이다", async () => {
  const texts = ["콜트", "55.8%", "–", "120,640"];
  const props = { columns: COLUMNS, cells: CELLS, label: LABEL, onPress: jest.fn(), expand };
  await render(<TableRow {...props} />);
  for (const text of texts) expect(cell(text)).toHaveStyle({ color: colors.ink });
  await screen.rerender(<TableRow {...props} dim />);
  for (const text of texts) expect(cell(text)).toHaveStyle({ color: colors["ink-3"] });
  expect(cell("S")).toHaveStyle({ color: tierColors.S.ink });
});

test("줄의 높이는 정해져 있고 끝 줄만 아래 모서리가 둥글다", async () => {
  const props = { columns: COLUMNS, cells: CELLS, label: LABEL, onPress: jest.fn() };
  const line = () => row().parent!;
  await render(<TableRow {...props} />);
  expect(line()).toHaveStyle({ height: 48 });
  expect(StyleSheet.flatten(line().parent!.props.style).borderBottomLeftRadius).toBeUndefined();
  await screen.rerender(<TableRow {...props} last />);
  expect(line().parent!).toHaveStyle({ backgroundColor: colors.surface, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 });
});

test("글자를 1.3배로 키우면 줄이 52 로 높아진다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} />, { wrapper: FontScaleProvider });
  expect(row().parent).toHaveStyle({ height: 52 });
});

test("줄의 높이를 준 만큼 선다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  // 부르는 쪽이 배율을 곱해 준 값이라 다시 곱하지 않는다
  await render(<TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} height={66} />, { wrapper: FontScaleProvider });
  expect(row().parent).toHaveStyle({ height: 66 });
});

describe("누르는 동안", () => {
  const last = (open: boolean) => <TableRow columns={COLUMNS} cells={CELLS} label={LABEL} onPress={jest.fn()} last expand={{ ...expand, open }} />;

  test("바탕이 놓인 면의 색으로 깔리고 끝 줄의 둥근 모서리를 넘지 않는다", async () => {
    await render(last(false));
    expect(StyleSheet.flatten(row().props.style).backgroundColor).toBeUndefined();
    await hold(row());
    expect(row()).toHaveStyle({ backgroundColor: colors["surface-hover"], borderBottomLeftRadius: 16, borderBottomRightRadius: 16 });
    await screen.unmount();
    await render(<Surface name="float">{last(false)}</Surface>);
    await hold(row());
    expect(row()).toHaveStyle({ backgroundColor: surfaceColors.float["surface-hover"] });
  });

  test("펼친 끝 줄은 아래로 이어지므로 각지다", async () => {
    await render(last(true));
    expect(StyleSheet.flatten(row().props.style).borderBottomLeftRadius).toBeUndefined();
  });

  test("펼침 단추의 화살표가 진해진다", async () => {
    await render(last(false));
    const stroke = () => toggle().queryAll(({ type }) => type === "RNSVGPath")[0]!.props.stroke.payload;
    const before = stroke();
    await hold(toggle());
    expect(stroke()).not.toBe(before);
  });
});

test("어디에 놓이든 칸 안의 부품은 카드 위의 색을 쓴다", async () => {
  await render(<TableRow columns={COLUMNS} cells={{ ...CELLS, tier: <Chip>챌린지</Chip> }} />);
  expect(screen.getByText("챌린지").parent).toHaveStyle({ backgroundColor: surfaceColors.card["control-bg"] });
});
