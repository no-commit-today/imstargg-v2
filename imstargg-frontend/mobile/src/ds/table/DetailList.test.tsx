import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet, View, type ViewProps } from "react-native";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { DetailList } from "./DetailList";

const DESCRIPTION = "경쟁전에서 이 브롤러가 밴된 비율이에요.";
const ITEMS = [
  { term: "밴률", description: DESCRIPTION, value: "4.1%" },
  { term: "전투", value: "120,640" },
  { term: "상대하기 어려운 브롤러", full: true, value: <View testID="pins" /> },
];

test("이름과 값을 차례대로 쓰고, 글이 아닌 값은 그대로 놓는다", async () => {
  await renderScreen(<DetailList items={ITEMS} />);
  expect(screen.getByText("전투")).toHaveStyle({ fontSize: 12, fontWeight: 600, color: colors["ink-2"] });
  expect(screen.getByText("120,640")).toHaveStyle({ fontSize: 14, fontWeight: 600, color: colors.ink });
  expect(screen.getByTestId("pins")).toBeOnTheScreen();
});

test("두 칸씩 놓고 `full` 은 한 줄을 다 쓴다", async () => {
  await renderScreen(<DetailList items={ITEMS} />);
  const list = screen.getByTestId("pins").parent!.parent!;
  expect(list).toHaveStyle({ flexDirection: "row", flexWrap: "wrap", gap: 8 });
  const [ban, battles, counters] = (list.children as { props: ViewProps }[]).map(({ props }) => StyleSheet.flatten(props.style));
  expect(ban).toMatchObject({ flexBasis: "40%", flexGrow: 1 });
  expect(battles).toEqual(ban);
  expect(counters).toMatchObject({ flexBasis: "100%" });
});

// 묶지 않으면 안드로이드는 자리로 줄을 세워 '이름, 이름, 값, 값' 으로 읽는다
test("항목마다 한 묶음이다", async () => {
  await renderScreen(<DetailList items={ITEMS} />);
  const list = screen.getByTestId("pins").parent!.parent!;
  expect((list.children as { props: ViewProps }[]).map(({ props }) => props.collapsable)).toEqual([false, false, false]);
});

test("설명이 있는 이름에만 물음표가 서고, 누르면 뜻이 뜬다", async () => {
  await renderScreen(<DetailList items={ITEMS} />);
  expect(screen.getAllByRole("button")).toHaveLength(1);
  await fireEvent.press(screen.getByRole("button", { name: "밴률 설명" }));
  expect(screen.getByText(DESCRIPTION)).toBeOnTheScreen();
});

// 한 줄이 36 이라 사이가 8 이면 물음표끼리 44 떨어져 48 인 누르는 범위가 겹친다
test("물음표가 위아래로 이어질 때만 줄 사이가 넓다", async () => {
  const gapOf = async (described: boolean[]) => {
    await renderScreen(<DetailList items={described.map((has, i) => ({ term: `항목${i}`, description: has ? DESCRIPTION : undefined, value: "1" }))} />);
    const { rowGap, gap } = StyleSheet.flatten(screen.getByText("항목0").parent!.parent!.parent!.props.style);
    await screen.unmount();
    return rowGap ?? gap;
  };
  expect(await gapOf([true, true, true, false])).toBe(12);
  expect(await gapOf([true, true, false, false])).toBe(8);
});

// 정보 창에는 이름을 모르는 수치(`?`)가 한 묶음에 둘 있다
test("이름이 같은 항목 둘을 모두 그리고 React 가 경고하지 않는다", async () => {
  const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
  await renderScreen(<DetailList items={[{ term: "?", value: "1,120" }, { term: "?", value: "2,240" }]} />);
  expect(screen.getAllByText("?")).toHaveLength(2);
  expect(screen.getByText("1,120")).toBeOnTheScreen();
  expect(screen.getByText("2,240")).toBeOnTheScreen();
  expect(error).not.toHaveBeenCalled();
});
