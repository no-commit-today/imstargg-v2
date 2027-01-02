import brawlers from "@fixtures/brawlers.json";
import { fireEvent, isHiddenFromAccessibility, screen, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { BrawlerResponse, BrawlerRole } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import { Text } from "~/ds/Text";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { TierRow } from "./TierRow";

const COLT = toBrawler(brawlers.content.find(({ id }) => id === 16000001) as BrawlerResponse);
const LABEL = "콜트, 대미지 딜러, 티어 S, 승률 55.8%, 픽률 9.4%";

const onToggle = jest.fn<void, [id: string]>();
const onPress = jest.fn<void, [id: number]>();
const show = (over: Partial<ComponentProps<typeof TierRow>> = {}) =>
  renderScreen(
    <TierRow
      brawler={COLT}
      tier="S"
      winRate={0.558}
      pickRate={0.094}
      showPickRate
      waiting={false}
      last={false}
      open={false}
      onToggle={onToggle}
      onPress={onPress}
      detail={<Text type="body-compact">펼친 내용</Text>}
      {...over}
    />,
  );

const words = () => screen.container.queryAll(({ type }) => type === "Text");
const written = () => words().map(({ children }) => children.join(""));
const colorOf = (text: string) => StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style).color;

test("줄은 역할까지 한 문장으로 읽히고 안의 배지는 따로 읽히지 않는다", async () => {
  await show();
  expect(screen.getByRole("link", { name: LABEL })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "콜트 더 보기" })).toBeOnTheScreen();
  expect(screen.queryAllByRole("img")).toEqual([]);
  expect(written()).toEqual(["콜트", "S", "55.8%", "9.4%"]);
  expect(words().filter((one) => !isHiddenFromAccessibility(one))).toEqual([]);
});

test("모르는 역할은 읽지 않는다", async () => {
  await show({ brawler: { ...COLT, role: "NEW_ROLE" as BrawlerRole } });
  expect(screen.getByRole("link", { name: "콜트, 티어 S, 승률 55.8%, 픽률 9.4%" })).toBeOnTheScreen();
});

test("픽률 열이 없어도 문장에는 그대로 있다", async () => {
  await show({ showPickRate: false });
  expect(written()).toEqual(["콜트", "S", "55.8%"]);
  expect(screen.getByRole("link", { name: LABEL })).toBeOnTheScreen();
});

test("줄은 그 브롤러의 번호로, 단추는 펼친 줄의 이름으로 알리고 펼친 줄에만 내용이 있다", async () => {
  const { unmount } = await show();
  await fireEvent.press(screen.getByRole("link", { name: LABEL }));
  await fireEvent.press(screen.getByRole("button", { name: "콜트 더 보기" }));
  expect([onPress.mock.calls, onToggle.mock.calls]).toEqual([[[16000001]], [["16000001"]]]);
  expect(screen.queryByText("펼친 내용")).toBeNull();
  await unmount();
  await show({ open: true });
  expect(screen.getByRole("button", { name: "콜트 더 보기" })).toBeExpanded();
  expect(within(screen.getByTestId("row-detail")).getByText("펼친 내용")).toBeOnTheScreen();
});

test("다른 조건을 받는 동안 이름과 숫자가 물러난다", async () => {
  const { unmount } = await show();
  expect(["콜트", "55.8%", "9.4%"].map(colorOf)).toEqual([colors.ink, colors.ink, colors.ink]);
  await unmount();
  await show({ waiting: true });
  expect(["콜트", "55.8%", "9.4%"].map(colorOf)).toEqual([colors["ink-3"], colors["ink-3"], colors["ink-3"]]);
});
