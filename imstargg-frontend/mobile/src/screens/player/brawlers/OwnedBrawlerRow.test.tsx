import playerBrawlers from "@fixtures/player-brawlers.json";
import { fireEvent, isHiddenFromAccessibility, screen } from "@testing-library/react-native";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl } from "@/domains/brawler/labels";
import type { PlayerBrawlerResponse } from "@/domains/player/dto";
import { toPlayerBrawler, type PlayerBrawler } from "@/domains/player/model";
import type { OwnedRow } from "@/features/owned-brawlers/ownedRows";
import { colors, rarityColors } from "~/ds/tokens";
import { renderScreen } from "../../../../tests/setup/render";
import { OwnedBrawlerRow } from "./OwnedBrawlerRow";

const OWNED = toPlayerBrawler(playerBrawlers.content.find(({ brawler }) => brawler.id === 16000001) as PlayerBrawlerResponse);
const COLT = OWNED.brawler!;
const ROW: OwnedRow = {
  brawler: COLT,
  owned: { ...OWNED, power: 11, trophies: 1248, highestTrophies: 1310, prestigeLevel: 2 },
  battles: 142,
  victories: 88,
  defeats: 52,
  draws: 2,
  winRate: 0.62,
};
const NO_BATTLES: OwnedRow = { ...ROW, battles: 0, victories: 0, defeats: 0, draws: 0, winRate: null };
const LABEL = "콜트, 대미지 딜러, 파워 11, 트로피 1,248, 전투 142, 승률 62.0%";

const onToggle = jest.fn<void, [id: string]>();
const onPress = jest.fn<void, [id: number]>();
type Props = ComponentProps<typeof OwnedBrawlerRow>;
const propsOf = (over: Partial<Props> = {}): Props => ({
  row: ROW,
  hasStats: true,
  trophyPercentile: "10.00",
  waiting: false,
  last: false,
  open: false,
  powerFits: true,
  onToggle,
  onPress,
  ...over,
});
const show = (over?: Partial<Props>) => renderScreen(<OwnedBrawlerRow {...propsOf(over)} />);
const showOwned = (over: Partial<PlayerBrawler>) => show({ row: { ...ROW, owned: { ...ROW.owned, ...over } }, open: true });

type Host = typeof screen.container;
/** 이 안에 보이는 글. 그린 차례다. */
const written = (one: Host = screen.container) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
const pictures = (one: Host = screen.container) => one.queryAll(({ type }) => type.includes("ExpoImage"));
/** 화면 읽기 도구가 읽는 차례. 이름을 적은 것은 그 이름으로 읽히고 안의 것은 따로 읽히지 않는다. */
const spoken = (one: Host = screen.container): string[] => {
  if (isHiddenFromAccessibility(one)) return [];
  const label: string | undefined = one.props["aria-label"] ?? one.props.accessibilityLabel;
  if (label) return [label];
  if (one.type === "Text") return [one.children.join("")];
  return one.children.flatMap((child) => (typeof child === "string" ? [] : spoken(child)));
};
const detail = () => screen.getByTestId("row-detail");
const roleIcon = (role: BrawlerRole = COLT.role) => pictures().find(({ props }) => props.recyclingKey === roleIconUrl(role));
const styleOf = (one: Host | undefined) => StyleSheet.flatten(one!.props.style);

test("줄은 한 문장이고, 들지 않는 화면에서도 파워를 읽는다", async () => {
  for (const powerFits of [true, false]) {
    const { unmount } = await show({ powerFits });
    expect(screen.getByRole("link", { name: LABEL })).toBeOnTheScreen();
    expect(spoken()).toEqual([LABEL, "콜트 더 보기"]);
    // 줄과 단추가 아닌 것은 그림도 따로 읽히지 않는다
    expect(screen.queryAllByRole("img")).toEqual([]);
    await unmount();
  }
});

test("초상의 바탕은 희귀도의 색이고, 빌드는 펼친 내용의 한 줄을 다 쓴다", async () => {
  await show({ open: true });
  const portrait = pictures().find(({ props }) => props.recyclingKey === COLT.portraitImageUrl)!;
  expect(portrait.parent).toHaveStyle({ backgroundColor: rarityColors.rare.bg });
  expect(styleOf(screen.getByText("빌드").parent!.parent!).flexBasis).toBe("100%");
});

test("모르는 역할이면 그 조각만 빠진다", async () => {
  await show({ row: { ...ROW, brawler: { ...COLT, role: "NEW_ROLE" as BrawlerRole } } });
  expect(screen.getByRole("link", { name: "콜트, 파워 11, 트로피 1,248, 전투 142, 승률 62.0%" })).toBeOnTheScreen();
  expect(pictures().map(({ props }) => props.recyclingKey)).toEqual([COLT.portraitImageUrl]);
  expect(written()).toEqual(["콜트", "P11 · 1,248", "142", "62.0%"]);
});

test("들지 않으면 작은 줄은 트로피뿐이고 파워가 빌드 다음에 선다", async () => {
  const rest = ["트로피 상위", "10.00%", "최고 트로피", "1,310", "승-패-무", "88-52-2", "프레스티지", "2"];
  const { unmount } = await show({ open: true });
  expect(written()).toEqual(["콜트", "P11 · 1,248", "142", "62.0%", "빌드", ...rest]);
  await unmount();
  await show({ open: true, powerFits: false });
  expect(written()).toEqual(["콜트", "1,248", "142", "62.0%", "빌드", "파워", "11", ...rest]);
});

test("통계가 없으면 '–', 통계는 있고 전투만 없으면 0 이다", async () => {
  const numbers = () => [written().slice(2, 4), written(detail())[written(detail()).indexOf("승-패-무") + 1]];
  const { unmount } = await show({ row: NO_BATTLES, hasStats: false, open: true });
  expect(screen.getByRole("link", { name: /트로피 1,248, 전투 기록 없음, 승률 기록 없음$/ })).toBeOnTheScreen();
  expect(numbers()).toEqual([["–", "–"], "–"]);
  expect(screen.getByLabelText("기록 없음")).toBeOnTheScreen();
  await unmount();
  await show({ row: NO_BATTLES, open: true });
  expect(screen.getByRole("link", { name: /트로피 1,248, 전투 0, 승률 기록 없음$/ })).toBeOnTheScreen();
  expect(numbers()).toEqual([["0", "–"], "0-0-0"]);
});

test("전투가 없는 줄만 역할 그림이 흐리다", async () => {
  const look = () => [
    styleOf(screen.getByText("콜트", { includeHiddenElements: true })).color,
    styleOf(screen.getByText("142", { includeHiddenElements: true, exact: true })).color,
    styleOf(roleIcon()).opacity,
  ];
  const { unmount } = await show();
  expect(look()).toEqual([colors.ink, colors.ink, undefined]);
  await unmount();
  // 새 시즌을 기다리는 동안은 글만 물러난다
  const waiting = await show({ waiting: true });
  expect(look()).toEqual([colors["ink-3"], colors["ink-3"], undefined]);
  await waiting.unmount();
  await show({ row: NO_BATTLES });
  expect(screen.getByText("콜트", { includeHiddenElements: true })).toHaveStyle({ color: colors["ink-3"] });
  expect(styleOf(roleIcon()).opacity).toBe(0.45);
});

test.each([
  ["TANK", 16],
  ["DAMAGE_DEALER", 17],
  ["ASSASSIN", 16],
  ["MARKSMAN", 16],
  ["ARTILLERY", 17],
  ["CONTROLLER", 16],
  ["SUPPORT", 16],
] as const)("역할 그림은 높이 16 에 그림의 폭을 따른다: %s", async (role, width) => {
  await show({ row: { ...ROW, brawler: { ...COLT, role } } });
  expect(styleOf(roleIcon(role))).toMatchObject({ width, height: 16 });
});

test("트로피 상위는 값이 있을 때만 있고 뒤의 0 을 지우지 않는다", async () => {
  const { unmount } = await show({ open: true });
  expect(screen.getByText("10.00%")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "트로피 상위 설명" })).toBeOnTheScreen();
  await unmount();
  await show({ open: true, trophyPercentile: undefined });
  expect(screen.queryByText("트로피 상위")).toBeNull();
  expect(screen.getByText("최고 트로피")).toBeOnTheScreen();
});

test("프레스티지 0 은 글자이고, 4 는 세 번째 그림에 4 다", async () => {
  const { unmount } = await showOwned({ prestigeLevel: 0 });
  expect(written(detail()).slice(-2)).toEqual(["프레스티지", "0"]);
  expect(screen.queryAllByRole("img")).toEqual([]);
  await unmount();
  await showOwned({ prestigeLevel: 4 });
  const badge = screen.getByRole("img", { name: "프레스티지 4" });
  expect(badge).toHaveProp("accessible", true);
  expect(pictures(badge).map(({ props }) => props.recyclingKey)).toEqual(["/assets/icon_trophy_brawler_prestige_3.webp"]);
  expect(written(badge)).toEqual(["4"]);
});

test("단추를 누르면 펼치고 줄을 누르면 그 id 로 부른다", async () => {
  await show();
  // 펼치지 않은 줄은 내용을 만들지 않는다
  expect(screen.queryByText("빌드")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "콜트 더 보기" }));
  expect(onToggle.mock.calls).toEqual([["16000001"]]);
  expect(onPress).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("link"));
  expect(onPress.mock.calls).toEqual([[16000001]]);
  expect(onToggle).toHaveBeenCalledTimes(1);
});

// 이름을 칠 때마다 화면이 다시 그려진다
test("같은 값으로 다시 부르면 다시 그리지 않는다", async () => {
  // Babel 은 펼침 뒤에 적은 getter 를 만들 때 한 번 읽어 값으로 바꾼다
  const read = jest.fn(() => COLT);
  const row = Object.defineProperty({ ...ROW }, "brawler", { get: read });
  function Screen() {
    const [query, type] = useState("");
    return (
      <>
        <Pressable role="button" aria-label="이름 치기" onPress={() => type(`${query}콜`)} />
        <OwnedBrawlerRow {...propsOf({ row })} last={query.length > 1} />
      </>
    );
  }
  await renderScreen(<Screen />);
  expect(read).toHaveBeenCalled();
  read.mockClear();
  await fireEvent.press(screen.getByRole("button", { name: "이름 치기" }));
  expect(read).not.toHaveBeenCalled();
  // 값이 바뀌면 다시 그린다
  await fireEvent.press(screen.getByRole("button", { name: "이름 치기" }));
  expect(read).toHaveBeenCalled();
});
