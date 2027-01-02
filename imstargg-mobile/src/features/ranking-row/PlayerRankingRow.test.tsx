import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { PlayerRanking, RankingPlayer } from "@/domains/ranking/model";
import { colors } from "~/ds/tokens";
import { PlayerRankingRow } from "./PlayerRankingRow";

const PLAYER: RankingPlayer = { tag: "#2PQ9L8YV", name: "제로투", nameColor: null, iconId: 28001238, iconImageUrl: null, clubName: "새벽 브롤" };
const RANKING: PlayerRanking = { country: "global", rank: 2, player: PLAYER, trophies: 97_880, rankChange: 2 };

const onPress = jest.fn<void, [tag: string]>();
const show = (props: Partial<ComponentProps<typeof PlayerRankingRow>> = {}) => render(<PlayerRankingRow ranking={RANKING} onPress={onPress} {...props} />);
const label = (): string => screen.getByRole("link").props.accessibilityLabel;
const colorOf = (text: string) => StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style).color;

test("순위와 변동부터 한 문장으로 읽히고 배지는 따로 읽히지 않는다", async () => {
  await show();
  expect(label()).toBe("2위, 2계단 오름, 제로투, 새벽 브롤, 트로피 97,880");
  expect(screen.queryAllByRole("img")).toEqual([]);
  expect(screen.queryAllByText(/./)).toEqual([]);
  expect(screen.getByText("▲2", { includeHiddenElements: true })).toBeOnTheScreen();
});

test("변동이 null 이면 신규, 0 이면 말하지 않는다", async () => {
  await show({ ranking: { ...RANKING, rankChange: null } });
  expect(label()).toBe("2위, 신규 진입, 제로투, 새벽 브롤, 트로피 97,880");
  expect(screen.getByText("신규", { includeHiddenElements: true })).toBeOnTheScreen();
  await screen.unmount();
  await show({ ranking: { ...RANKING, rankChange: 0 } });
  expect(label()).toBe("2위, 제로투, 새벽 브롤, 트로피 97,880");
  expect(screen.queryByText(/신규|[▲▼]/, { includeHiddenElements: true })).toBeNull();
});

test("클럽이 없거나 빈칸뿐이면 클럽 없음이다", async () => {
  for (const clubName of ["", "  "]) {
    await show({ ranking: { ...RANKING, player: { ...PLAYER, clubName } } });
    expect(label()).toBe("2위, 2계단 오름, 제로투, 클럽 없음, 트로피 97,880");
    expect(screen.getByText("클럽 없음", { includeHiddenElements: true })).toBeOnTheScreen();
    await screen.unmount();
  }
});

test("누르면 그 태그로 부른다", async () => {
  await show();
  await fireEvent.press(screen.getByRole("link"));
  expect(onPress.mock.calls).toEqual([["#2PQ9L8YV"]]);
});

test("흐린 줄은 이름과 숫자만 물러난다", async () => {
  await show({ ranking: { ...RANKING, rank: 6, rankChange: 0 } });
  expect(["6", "제로투", "새벽 브롤", "97,880"].map(colorOf)).toEqual([colors["ink-2"], colors.ink, colors["ink-3"], colors.ink]);
  await screen.unmount();
  await show({ ranking: { ...RANKING, rank: 6, rankChange: 0 }, dim: true });
  expect(["6", "제로투", "새벽 브롤", "97,880"].map(colorOf)).toEqual(Array(4).fill(colors["ink-3"]));
  expect(StyleSheet.flatten(screen.getByRole("link").props.style).opacity).toBeUndefined();
});
