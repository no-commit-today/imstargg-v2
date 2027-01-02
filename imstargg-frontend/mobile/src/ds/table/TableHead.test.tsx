import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { processColor, StyleSheet, type ViewProps } from "react-native";
import type { TableSort } from "@/lib/sort";
import { colors, motion } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { RATE_WIDTH, type TableColumn } from "./columns";
import { TableHead } from "./TableHead";

type Key = "name" | "tier" | "winRate" | "averageRank" | "battles" | "toggle";

const DESCRIPTION = "전투를 마친 순위의 평균이에요. 작을수록 좋아요.";
const COLUMNS: readonly TableColumn<Key>[] = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "tier", title: "티어", width: 44, align: "center", sortable: true },
  { key: "winRate", title: "승률", width: RATE_WIDTH, sortable: true },
  { key: "averageRank", title: "평균 순위", width: 80, sortable: true, description: DESCRIPTION },
  { key: "battles", title: "전투", width: 88 },
  { key: "toggle", title: "", width: 44 },
];
const DESCENDING: TableSort<Key> = { key: "winRate", order: "descending" };
const ASCENDING: TableSort<Key> = { key: "winRate", order: "ascending" };

const button = (name: string) => screen.getByRole("button", { name });
/** 정렬 단추의 화살표: 색과 지금 돌아간 각도. 쉬는 화살표는 돌지 않는다. */
const arrow = (name: string) => {
  const [path] = button(name).queryAll(({ type }) => type === "RNSVGPath");
  const [turn] = button(name).queryAll(({ props }) => props.jestAnimatedStyle);
  return { color: path!.props.stroke.payload, rotate: turn?.props.jestAnimatedStyle.value.transform[0].rotate };
};
/** 머리 하나의 뿌리. */
const head = () => screen.getByText("브롤러").parent!.parent!.parent!;
/** 머리 맨 아래의 띠. */
const strips = () => head().queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2);

test.each([
  ["승률 정렬, 내림차순", DESCENDING, ASCENDING],
  ["승률 정렬, 오름차순", ASCENDING, DESCENDING],
  ["티어 정렬", ASCENDING, { key: "tier", order: "descending" }],
  ["승률 정렬", undefined, DESCENDING],
])("정렬 머리는 지금 방향을 읽고 누르면 다음 방향을 부른다: %s", async (name, sort, next) => {
  const onSort = jest.fn();
  await renderScreen(<TableHead columns={COLUMNS} sort={sort} onSort={onSort} />);
  await fireEvent.press(button(name));
  expect(onSort.mock.calls).toEqual([[next]]);
});

test("정렬하는 열만 담은 상태의 `setSort` 를 그대로 받는다", async () => {
  const columns: readonly TableColumn<"name" | "role" | "trophies">[] = [
    { key: "name", title: "플레이어", width: "fill" },
    { key: "role", title: "역할", width: 60, sortable: true },
    { key: "trophies", title: "트로피", width: 88, sortable: true },
  ];
  function Members() {
    const [sort, setSort] = useState<TableSort<"role" | "trophies">>({ key: "trophies", order: "descending" });
    return <TableHead columns={columns} sort={sort} onSort={setSort} />;
  }
  await render(<Members />);
  await fireEvent.press(button("역할 정렬"));
  expect(button("역할 정렬, 내림차순")).toBeOnTheScreen();
  expect(button("트로피 정렬")).toBeOnTheScreen();
});

test("정렬 중인 열만 진하고, 화살표가 오름차순이면 반 바퀴 돌아 위를 향한다", async () => {
  jest.useFakeTimers();
  const head = (sort: TableSort<Key>) => <TableHead columns={COLUMNS.slice(0, 3)} sort={sort} />;
  const settle = () => act(async () => jest.advanceTimersByTime(motion.state * 2));
  await render(head(DESCENDING));
  await settle();
  expect(screen.getByText("승률")).toHaveStyle({ color: colors.ink });
  expect(screen.getByText("티어")).toHaveStyle({ color: colors["ink-3"] });
  expect(arrow("승률 정렬, 내림차순")).toEqual({ color: processColor(colors.ink), rotate: "0deg" });
  expect(arrow("티어 정렬")).toEqual({ color: processColor(colors["ink-3"]), rotate: undefined });
  await screen.rerender(head(ASCENDING));
  await settle();
  expect(arrow("승률 정렬, 오름차순").rotate).toBe("180deg");
  jest.useRealTimers();
});

test("물음표를 눌러도 정렬되지 않는다", async () => {
  const onSort = jest.fn();
  await renderScreen(<TableHead columns={COLUMNS} onSort={onSort} />);
  await fireEvent.press(button("평균 순위 설명"));
  expect(screen.getByText(DESCRIPTION)).toBeOnTheScreen();
  expect(onSort).not.toHaveBeenCalled();
});

test("정렬하지 않는 열은 글자만 있고, 제목이 빈 열은 자리만 있다", async () => {
  await renderScreen(<TableHead columns={COLUMNS} />);
  expect(screen.getAllByRole("button").map(({ props }) => props.accessibilityLabel)).toEqual(["티어 정렬", "승률 정렬", "평균 순위 정렬", "평균 순위 설명"]);
  expect(screen.getByText("전투").parent!.props.role).toBeUndefined();
  expect(head().children).toHaveLength(COLUMNS.length);
  expect(screen.queryByText("")).toBeNull();
});

// 물음표의 누르는 자리는 옆 열 위로 나간다. 머리가 뷰로 남지 않으면 올린 칸이 표의 줄보다 뒤로 옮겨진다
test("물음표가 있는 칸만 옆 열 위에 있고, 머리가 그 차례를 가둔다", async () => {
  await renderScreen(<TableHead columns={COLUMNS} />);
  const above = (head().children as { props: ViewProps }[]).map(({ props }) => StyleSheet.flatten(props.style)?.zIndex);
  expect(above).toEqual([undefined, undefined, undefined, 1, undefined, undefined]);
  expect(head()).toHaveProp("collapsable", false);
});

test("오른쪽 맞춤 열은 화살표가 글자 앞에 서고, 물음표는 열 밖에 걸려 글자의 끝이 숫자와 맞는다", async () => {
  await renderScreen(<TableHead columns={COLUMNS} />);
  expect(button("티어 정렬")).toHaveStyle({ flexDirection: "row", justifyContent: "center", minWidth: 44, height: 44 });
  expect(button("승률 정렬")).toHaveStyle({ flexDirection: "row-reverse" });
  expect(StyleSheet.flatten(button("승률 정렬").parent!.props.style).marginRight).toBeUndefined();
  expect(button("평균 순위 정렬").parent).toHaveStyle({ marginRight: -16 });
});

test("앞 열의 물음표가 정렬 단추를 덮는 만큼, 끝 열은 오른쪽 여백까지 닿는다", async () => {
  const columns: readonly TableColumn<Key>[] = [COLUMNS[3]!, { ...COLUMNS[4]!, sortable: true }];
  await renderScreen(<TableHead columns={columns} />);
  // 제 정렬 단추 쪽으로는 넓히지 않는다
  expect(button("평균 순위 설명")).toHaveStyle({ marginLeft: 0 });
  expect(button("평균 순위 정렬").props.hitSlop).toBeUndefined();
  expect(button("전투 정렬")).toHaveProp("hitSlop", { right: 12 });
});

test("바쁨 띠는 150ms 전에 보이지 않는다", async () => {
  jest.useFakeTimers();
  await render(<TableHead columns={COLUMNS.slice(0, 1)} busy />);
  await act(async () => jest.advanceTimersByTime(149));
  expect(strips()).toHaveLength(0);
  await act(async () => jest.advanceTimersByTime(1));
  expect(strips()).toHaveLength(1);
  expect(strips()[0]).toHaveStyle({ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.ink });
  await screen.rerender(<TableHead columns={COLUMNS.slice(0, 1)} />);
  expect(strips()).toHaveLength(0);
  jest.useRealTimers();
});

test("위에 붙은 머리는 모서리가 각지다", async () => {
  await render(<TableHead columns={COLUMNS.slice(0, 1)} />);
  expect(head()).toHaveStyle({ height: 44, borderTopLeftRadius: 16, borderTopRightRadius: 16 });
  await screen.rerender(<TableHead columns={COLUMNS.slice(0, 1)} stuck />);
  expect(StyleSheet.flatten(head().props.style).borderTopLeftRadius).toBeUndefined();
});
