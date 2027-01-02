import { fireEvent, isHiddenFromAccessibility, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { Player, PlayerFame, PlayerRanked } from "@/domains/player/model";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { colors } from "~/ds/tokens";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { renderScreen } from "../../../tests/setup/render";
import { PlayerHead } from "./PlayerHead";

const RANKED: PlayerRanked = {
  seasonId: 51,
  current: { rank: "MASTERS_2", elo: 9250 },
  highestSeason: { rank: "MASTERS_3", elo: 9512 },
  highestAllTime: { rank: "PRO", elo: 11979 },
};
const FAME: PlayerFame = { fame: 66242, tierName: "Solar", tier: "SOLAR", tierLevel: 2, tierImageUrl: "https://cdn.imstargg.com/fame/solar.png" };
const PLAYER: Player = {
  tag: "#88J8Q9RPV",
  name: "HelloWorld",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: "https://cdn.imstargg.com/player/icon/28000000.png",
  trophies: 36670,
  highestTrophies: 37120,
  expLevel: 212,
  expPoints: 0,
  victories3vs3: 18452,
  victoriesSolo: 1204,
  victoriesDuo: 2318,
  totalPrestigeLevel: 3,
  ranked: RANKED,
  fame: FAME,
  club: { tag: "#2PQ9L8YV", name: "브롤 연구소" },
};
const PERCENTILE = { trophy: "64.20", ranked: "0.35" };
const RENEWAL: RenewalView = { state: "done", checked: false, renewedAt: null, renew: () => undefined };

const onPressClub = jest.fn<void, [tag: string]>();
const renderHead = (props: Partial<ComponentProps<typeof PlayerHead>> = {}) =>
  renderScreen(<PlayerHead tag="#88J8Q9RPV" player={PLAYER} percentile={PERCENTILE} renewal={RENEWAL} onPressClub={onPressClub} {...props} />);

/** 화면 읽기 도구가 읽는 차례. 이름을 적은 것은 그 이름으로 읽히고 안의 것은 따로 읽히지 않는다. */
const spoken = (one = screen.container): string[] => {
  if (isHiddenFromAccessibility(one)) return [];
  const label: string | undefined = one.props["aria-label"] ?? one.props.accessibilityLabel;
  if (label) return [label];
  if (one.type === "Text") return [one.children.join("")];
  return one.children.flatMap((child) => (typeof child === "string" ? [] : spoken(child)));
};
/** 머리의 띠(이름 · 태그 · 갱신) 다음에 읽히는 것. */
const values = () => spoken().slice(spoken().indexOf("갱신했어요") + 1);
/** 덩어리의 폭. */
const waitingWidths = () =>
  screen.container
    .queryAll(({ type, props, children }) => type === "View" && !children.length && (props["aria-hidden"] ?? props.accessibilityElementsHidden) === true)
    .map(({ props }) => StyleSheet.flatten(props.style).width);

test("경쟁전이 있으면 트로피와 경쟁전 두 칸, 레벨 줄과 승리 줄이다", async () => {
  await renderHead();
  expect(values()).toEqual([
    "트로피, 36,670",
    "상위 64.20%",
    "상위 64.20% 설명",
    "최고 37,120",
    "경쟁전 시즌 51, 마스터 II",
    "9,250",
    "상위 0.35%",
    "상위 0.35% 설명",
    "최고 마스터 III, 프로",
    "레벨 212, 프레스티지 3, 태양 명성 II 66,242",
    "3v3 승 18,452, 쇼다운 승 3,522",
    "클럽 브롤 연구소",
  ]);
});

test("명성이 없으면 레벨 줄에서 그 조각만 뺀다", async () => {
  await renderHead({ player: { ...PLAYER, fame: null } });
  expect(values()).toContain("레벨 212, 프레스티지 3");
});

test("경쟁전이 없거나 지금 랭크가 없으면 명성 칸이고 레벨 줄이 없다", async () => {
  for (const ranked of [null, { ...RANKED, current: { rank: null, elo: 0 } }]) {
    const { unmount } = await renderHead({ player: { ...PLAYER, ranked } });
    expect(values()).toEqual([
      "트로피, 36,670",
      "상위 64.20%",
      "상위 64.20% 설명",
      "최고 37,120",
      "명성, 태양 II, 66,242",
      "레벨 212, 프레스티지 3",
      "3v3 승 18,452, 쇼다운 승 3,522",
      "클럽 브롤 연구소",
    ]);
    await unmount();
  }
});

test("명성도 없으면 레벨 칸이다", async () => {
  await renderHead({ player: { ...PLAYER, ranked: null, fame: null } });
  expect(values().slice(4, 7)).toEqual(["레벨, 212", "프레스티지 3", "3v3 승 18,452, 쇼다운 승 3,522"]);
});

test("모르는 명성 등급은 응답의 이름이다", async () => {
  const fame = { ...FAME, tier: null, tierName: "Cosmic III" };
  const { unmount } = await renderHead({ player: { ...PLAYER, fame } });
  expect(values()).toContain("레벨 212, 프레스티지 3, Cosmic III 66,242");
  await unmount();
  await renderHead({ player: { ...PLAYER, ranked: null, fame } });
  expect(values()).toContain("명성, Cosmic III, 66,242");
});

test("최고 랭크는 있는 것만 잇는다", async () => {
  const none = { rank: null, elo: 0 };
  for (const [ranked, best] of [
    [{ ...RANKED, highestSeason: none }, ["최고 프로"]],
    [{ ...RANKED, highestAllTime: none }, ["최고 마스터 III"]],
    [{ ...RANKED, highestSeason: none, highestAllTime: none }, []],
  ] as const) {
    const { unmount } = await renderHead({ player: { ...PLAYER, ranked } });
    const all = values();
    expect(all.slice(all.indexOf("상위 0.35% 설명") + 1, all.indexOf("레벨 212, 프레스티지 3, 태양 명성 II 66,242"))).toEqual(best);
    await unmount();
  }
});

test("쇼다운 승은 솔로와 듀오의 합이다", async () => {
  await renderHead({ player: { ...PLAYER, victories3vs3: 0, victoriesSolo: 1000, victoriesDuo: 234 } });
  expect(values()).toContain("3v3 승 0, 쇼다운 승 1,234");
});

test("백분위는 응답의 글자 그대로다", async () => {
  await renderHead({ percentile: { trophy: "64.20", ranked: "100.00" } });
  expect(screen.getByText("상위 64.20%")).toBeOnTheScreen();
  expect(screen.getByText("상위 100.00%")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "상위 100.00% 설명" }));
  expect(screen.getByText(METRIC_DESCRIPTION.rankedPercentile)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  await fireEvent.press(screen.getByRole("button", { name: "상위 64.20% 설명" }));
  expect(screen.getByText(METRIC_DESCRIPTION.trophyPercentile)).toBeOnTheScreen();
});

test("기다리면 자리를 비워 두고, 없으면 줄을 뺀다. '–' 는 어디에도 없다", async () => {
  const trophies = () => values().slice(0, values().indexOf("경쟁전 시즌 51, 마스터 II"));
  const ranked = () => values().slice(values().indexOf("경쟁전 시즌 51, 마스터 II") + 1, values().indexOf("최고 마스터 III, 프로"));
  const { unmount } = await renderHead({ percentile: undefined });
  expect(waitingWidths()).toEqual([88]);
  expect(trophies()).toEqual(["트로피, 36,670", "최고 37,120"]);
  expect(ranked()).toEqual(["9,250"]);
  await unmount();

  for (const [percentile, trophyLines, rankedLines] of [
    [null, [], []],
    [{ trophy: null, ranked: "0.35" }, [], ["상위 0.35%", "상위 0.35% 설명"]],
    [{ trophy: "64.20", ranked: null }, ["상위 64.20%", "상위 64.20% 설명"], []],
  ] as const) {
    const view = await renderHead({ percentile });
    expect(waitingWidths()).toEqual([]);
    expect(trophies()).toEqual(["트로피, 36,670", ...trophyLines, "최고 37,120"]);
    expect(ranked()).toEqual(["9,250", ...rankedLines]);
    expect(screen.queryByText(/–/, { includeHiddenElements: true })).toBeNull();
    await view.unmount();
  }
});

test("클럽을 누르면 그 클럽의 태그를 넘기고, 클럽이 없으면 링크가 없다", async () => {
  const { unmount } = await renderHead();
  const link = screen.getByRole("link", { name: "클럽 브롤 연구소" });
  await fireEvent.press(link);
  expect(onPressClub.mock.calls).toEqual([["#2PQ9L8YV"]]);
  await unmount();

  await renderHead({ player: { ...PLAYER, club: null } });
  expect(screen.queryByRole("link")).toBeNull();
  expect(values().at(-1)).toBe("3v3 승 18,452, 쇼다운 승 3,522");
  // 이을 것이 없으면 끝의 가운뎃점도 없다
  const { children } = screen.getByLabelText("3v3 승 18,452, 쇼다운 승 3,522");
  expect(children.filter((child) => typeof child !== "string" && child.type === "Text")).toHaveLength(1);
});

test("클럽 이름은 한 줄이고 누르는 동안 짙어진다", async () => {
  await renderHead();
  const name = () => screen.getByText("브롤 연구소", { includeHiddenElements: true });
  expect(name().props.numberOfLines).toBe(1);
  expect(name()).toHaveStyle({ color: colors["ink-2"] });
  await fireEvent(screen.getByRole("link"), "responderGrant", { persist: () => undefined, nativeEvent: {} });
  expect(name()).toHaveStyle({ color: colors.ink });
});

test("칸과 줄은 한 문장씩 읽히고 가운뎃점은 읽히지 않는다", async () => {
  for (const player of [PLAYER, { ...PLAYER, ranked: null }]) {
    const { unmount } = await renderHead({ player });
    expect(spoken().filter((sentence) => sentence.includes("·"))).toEqual([]);
    const sentences = values().filter((one) => one.includes(", "));
    expect(sentences.length).toBeGreaterThan(3);
    for (const sentence of sentences) expect(screen.getByLabelText(sentence)).toHaveProp("accessible", true);
    await unmount();
  }
});

test("'상위 N%' 와 물음표가 한 묶음이고, 아래 줄은 물음표를 덮지 않으면서 짚으면 읽힌다", async () => {
  await renderHead();
  // 물음표의 상자는 아래 줄에 걸친다. 묶음이 아니면 안드로이드는 아래 줄을 물음표보다 먼저 읽는다
  for (const text of ["상위 64.20%", "상위 0.35%"]) {
    const row = screen.getByText(text).parent!;
    expect(row).toHaveProp("collapsable", false);
    expect(spoken(row)).toEqual([text, `${text} 설명`]);
  }
  // pointerEvents 가 none 이면 읽기 도구를 켜고 손가락으로 짚어도 안드로이드가 읽지 않는다. 물음표가 든 줄을 위로 올린다
  const layerOf = (one: ReturnType<typeof screen.getByText>) => StyleSheet.flatten(one.props.style).zIndex ?? 0;
  for (const [above, below] of [["상위 64.20%", "최고 37,120"], ["상위 0.35%", "최고 마스터 III, 프로"]] as const) {
    expect(layerOf(screen.getByText(above).parent!)).toBeGreaterThan(layerOf(screen.getByLabelText(below)));
  }
  for (const one of screen.container.queryAll(({ props }) => props.accessible === true)) expect(one).not.toHaveStyle({ pointerEvents: "none" });
});

test("받는 동안 태그는 보이고 복사 버튼은 없다", async () => {
  await renderHead({ player: undefined, percentile: undefined });
  expect(spoken()).toEqual(["전적 갱신", "#88J8Q9RPV", "갱신했어요", "트로피"]);
  // 얼굴 · 이름, 트로피의 값과 두 줄, 둘째 칸의 이름 · 값과 두 줄, 아래 두 줄
  expect(waitingWidths()).toEqual([64, 120, 104, 88, 72, 80, 104, 88, 72, 232, 284]);
  const busy = () => screen.container.queryAll((one) => one.props["aria-busy"] ?? one.props.accessibilityState?.busy);
  expect(busy()).toHaveLength(1);
  expect(busy()[0]).toContainElement(screen.getByText("트로피"));

  await screen.rerender(<PlayerHead tag="#88J8Q9RPV" player={PLAYER} percentile={undefined} renewal={RENEWAL} onPressClub={onPressClub} />);
  expect(busy()).toEqual([]);
  expect(screen.getByRole("button", { name: "태그 #88J8Q9RPV 복사" })).toBeOnTheScreen();
});
