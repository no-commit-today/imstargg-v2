import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Tabs } from "./Tabs";
import { colors, textStyles } from "./tokens";

const ITEMS = [
  { key: "battles", label: "배틀" },
  { key: "brawlers", label: "브롤러", count: "107/108" },
] as const;

test("탭의 덧붙임이 이름에 읽힌다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByRole("tab", { name: "브롤러 107/108" })).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "배틀" })).toBeOnTheScreen();
});

// 안드로이드는 바탕이 없는 View 를 만들지 않아 역할과 이름이 사라진다
test("탭의 묶음은 늘 만들어지고 이름으로 읽힌다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByLabelText("플레이어 보기")).toHaveProp("role", "tablist");
  expect(screen.getByLabelText("플레이어 보기")).toHaveProp("collapsable", false);
});

test("지금 탭만 고른 것으로 읽히고 굵고 진하다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  expect(screen.getByRole("tab", { name: "배틀" })).toBeSelected();
  expect(screen.getByRole("tab", { name: "브롤러 107/108" })).not.toBeSelected();
  expect(screen.getByText("배틀")).toHaveStyle({ color: colors.ink, fontWeight: textStyles["tab-strong"].fontWeight });
  expect(screen.getByText("브롤러")).toHaveStyle({ color: colors["ink-3"], fontWeight: textStyles.tab.fontWeight });
});

test("누르면 그 탭의 열쇠를 부른다", async () => {
  const onPress = jest.fn();
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={onPress} />);
  await userEvent.press(screen.getByRole("tab", { name: "브롤러 107/108" }));
  expect(onPress).toHaveBeenCalledWith("brawlers");
});

test("누르는 동안 글자가 진해진다", async () => {
  await render(<Tabs label="플레이어 보기" items={ITEMS} current="battles" onPress={jest.fn()} />);
  await fireEvent(screen.getByRole("tab", { name: "브롤러 107/108" }), "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(screen.getByText("브롤러")).toHaveStyle({ color: colors.ink });
});
