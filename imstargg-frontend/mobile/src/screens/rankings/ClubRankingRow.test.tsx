import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { ClubRanking } from "@/domains/ranking/model";
import { colors } from "~/ds/tokens";
import { ClubRankingRow, clubMembersFit, clubTagFits } from "./ClubRankingRow";

const RANKING: ClubRanking = { country: "global", rank: 4, tag: "#2PQ9L8YV", name: "별빛 클럽", badgeId: 8000021, badgeImageUrl: null, trophies: 3_812_345, memberCount: 28, rankChange: null };

const onPress = jest.fn<void, [tag: string]>();
const show = (props: Partial<ComponentProps<typeof ClubRankingRow>> = {}) => render(<ClubRankingRow ranking={RANKING} showTag dim={false} last={false} onPress={onPress} {...props} />);
const hidden = { includeHiddenElements: true };
const texts = () => screen.getAllByText(/./, hidden).map(({ children }) => children.join(""));
const colorOf = (text: string) => StyleSheet.flatten(screen.getByText(text, hidden).props.style).color;

test("클럽의 문장에는 멤버 수가 있고 태그는 없다", async () => {
  await show();
  const label = "4위, 신규 진입, 별빛 클럽, 멤버 28/30, 트로피 3,812,345";
  expect(screen.getByRole("link").props.accessibilityLabel).toBe(label);
  expect([screen.queryAllByRole("img"), screen.queryAllByText(/./)]).toEqual([[], []]);
  expect(texts()).toEqual(["4", "신규", "별빛 클럽", "#2PQ9L8YV", "· 멤버 28/30", "3,812,345"]);
  await screen.unmount();
  await show({ showTag: false, ranking: { ...RANKING, rankChange: 0 } });
  expect(screen.getByRole("link").props.accessibilityLabel).toBe(label.replace("신규 진입, ", ""));
  expect(texts()).toEqual(["4", "별빛 클럽", "멤버 28/30", "3,812,345"]);
  await screen.unmount();
  // 글자가 줄어도 읽는 문장은 그대로다
  await show({ showTag: false, showMembersWord: false });
  expect(screen.getByRole("link").props.accessibilityLabel).toBe(label);
  expect(texts()).toEqual(["4", "신규", "별빛 클럽", "28/30", "3,812,345"]);
});

// 화면의 좌우 16 을 뺀 것이 표의 폭이다. 393 으로 부르는 안드로이드의 폭은 392.727 이다
test.each([
  [391, 1, false],
  [1080 / 2.75, 1, true],
  [393, 1, true],
  [456, 1.3, false],
  [457, 1.3, true],
])("열 자 태그가 드는 폭에서만 태그를 보인다: 화면 %s · 글자 %s배면 %s", (screenWidth, scale, fits) => {
  expect(clubTagFits(screenWidth - 32, scale)).toBe(fits);
});

test.each([
  [320, 1, true],
  [320, 1.15, true],
  [330, 1.3, false],
  [331, 1.3, true],
])("'멤버 30/30' 이 드는 폭에서만 '멤버' 를 적는다: 화면 %s · 글자 %s배면 %s", (screenWidth, scale, fits) => {
  expect(clubMembersFit(screenWidth - 32, scale)).toBe(fits);
});

test("누르면 그 태그로 부른다", async () => {
  await show();
  await fireEvent.press(screen.getByRole("link"));
  expect(onPress.mock.calls).toEqual([["#2PQ9L8YV"]]);
});

test("흐린 줄은 이름과 숫자만 물러난다", async () => {
  const values = ["4", "별빛 클럽", "3,812,345"];
  await show();
  expect(values.map(colorOf)).toEqual([colors["ink-2"], colors.ink, colors.ink]);
  await screen.unmount();
  await show({ dim: true });
  expect(values.map(colorOf)).toEqual(Array(3).fill(colors["ink-3"]));
});
