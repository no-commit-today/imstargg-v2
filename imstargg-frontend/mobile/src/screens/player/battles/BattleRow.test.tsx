import { act, fireEvent, isHiddenFromAccessibility, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import type { Brawler } from "@/domains/brawler/model";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { GAME_ART } from "~/ds/gameArt";
import { colors, motion } from "~/ds/tokens";
import { renderScreen } from "../../../../tests/setup/render";
import { BattleRow } from "./BattleRow";
import { toBattleRows } from "./battleRows";

const ME = "#88J8Q9RPV";
const NOW = Date.parse("2026-12-06T12:00:00Z");
const TIME = "2026-12-06T11:48:00Z";

type Stats = [kills: number, deaths: number, damageDealt: number];
type PlayerOptions = {
  tag?: string;
  /** null 이면 모르는 브롤러다. */
  brawler?: string | null;
  trophies?: number;
  stats?: Stats;
  rankedRank?: RankedRank;
  ban?: string;
};
const brawlerOf = (name: string): Brawler => ({
  id: 16000001,
  name,
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: "https://cdn.test/portrait.webp",
  pinImageUrl: "https://cdn.test/pin.webp",
});
/** 태그를 적지 않으면 이름에서 만든다. */
const playerOf = (name: string, { tag = `#${name}`, brawler = "콜트", trophies, stats, rankedRank, ban }: PlayerOptions = {}): BattlePlayer => ({
  tag,
  name,
  rankedRank: rankedRank ?? null,
  brawler: { brawler: brawler === null ? null : brawlerOf(brawler), power: 11, trophies: trophies ?? null, trophyChange: null },
  stats: stats ? { kills: stats[0], deaths: stats[1], damageDealt: stats[2] } : null,
  bannedBrawler: ban ? brawlerOf(ban) : null,
});
const meOf = (options: PlayerOptions = {}) => playerOf("나", { ...options, tag: ME });
const battleOf = (over: Partial<Battle> = {}): Battle => ({
  battleTime: TIME,
  event: { id: 15000007, modeId: 2, modeColorKey: "heist", modeName: "하이스트", modeIconUrl: null, mapName: "뜨거운 감자" },
  mode: "HEIST",
  type: "RANKED",
  result: "victory",
  duration: 100,
  starPlayerTag: null,
  rank: null,
  trophyChange: 8,
  teams: [[meOf()], [playerOf("Kairos")]],
  resultType: "RESULT",
  ...over,
});
const rankedOf = (teams: BattlePlayer[][]): Partial<Battle> => ({ result: null, rank: 1, resultType: "RANK", teams });

const onToggle = jest.fn<void, [key: string]>();
const onPressPlayer = jest.fn<void, [tag: string]>();
const show = (over?: Partial<Battle>, open = true) => {
  const [item] = toBattleRows([{ content: [battleOf(over)], hasNext: false }], ME);
  return renderScreen(<BattleRow item={item!} now={NOW} open={open} onToggle={onToggle} onPressPlayer={onPressPlayer} />);
};
/** 접힌 줄. */
const showRow = (over?: Partial<Battle>) => show(over, false);

type Host = typeof screen.container;
const styleOf = (one: Host) => StyleSheet.flatten(one.props.style);
/** 이 안에 보이는 글. 그린 차례다. */
const written = (one: Host = screen.container) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
const pictures = (one: Host = screen.container) => one.queryAll(({ type }) => type.includes("ExpoImage"));
/** 브롤러의 이름 뒤에 붙는 글. */
const POWER = "\u00a0· P11";
/** 화면 읽기 도구가 읽는 차례. 이름을 적은 것은 그 이름으로 읽히고 안의 것은 따로 읽히지 않는다. */
const spoken = (one: Host = screen.container): string[] => {
  if (isHiddenFromAccessibility(one)) return [];
  const label: string | undefined = one.props["aria-label"] ?? one.props.accessibilityLabel;
  if (label) return [label];
  if (one.type === "Text") return [one.children.join("")];
  return one.children.flatMap((child) => (typeof child === "string" ? [] : spoken(child)));
};
const detail = () => screen.getByTestId("battle-detail");
/** 펼친 전투에서 이렇게 시작하는 문장으로 읽히는 줄. */
const line = (start: string) => screen.getByLabelText(new RegExp(`^${start}, `));
/** 팀 카드의 열 제목 줄. */
const columnTitles = () => screen.getAllByText("플레이어", { includeHiddenElements: true }).map((title) => written(title.parent!.parent!));

describe("접힌 줄", () => {
  test("줄을 누르면 그 줄의 열쇠로 부르고, 펼침 상태가 읽힌다", async () => {
    const second = toBattleRows([{ content: [battleOf(), battleOf()], hasNext: false }], ME)[1]!;
    const row = (open: boolean) => <BattleRow item={second} now={NOW} open={open} onToggle={onToggle} onPressPlayer={onPressPlayer} />;
    const { unmount } = await renderScreen(row(false));
    const button = screen.getByRole("button", { name: "승리, 하이스트, 뜨거운 감자, 12분 전, 콜트 파워 11, 트로피 8 오름" });
    expect(button).toBeCollapsed();
    expect(screen.queryByTestId("battle-detail")).toBeNull();
    await fireEvent.press(button);
    expect(onToggle.mock.calls).toEqual([[`${TIME}#1`]]);
    await unmount();
    await renderScreen(row(true));
    expect(screen.getByRole("button")).toBeExpanded();
    // 버튼 안에 두면 읽기 도구가 다른 플레이어를 고르지 못한다
    expect(screen.getByRole("button").parent).toBe(detail().parent);
  });

  test("펼친 줄은 꺾쇠가 뒤집혀 있다", async () => {
    jest.useFakeTimers();
    for (const [open, rotate] of [[false, "0deg"], [true, "180deg"]] as const) {
      const { unmount } = await show({}, open);
      await act(async () => jest.advanceTimersByTime(motion.state * 2));
      const [chevron] = screen.getByRole("button").queryAll(({ props }) => props.jestAnimatedStyle);
      expect(chevron!.props.jestAnimatedStyle.value.transform).toEqual([{ rotate }]);
      await unmount();
    }
    jest.useRealTimers();
  });

  test("팀이 없는 전투는 버튼이 아니고 한 문장으로 읽힌다", async () => {
    await show({ teams: [[], []] });
    expect(screen.queryByRole("button")).toBeNull();
    expect(spoken()).toEqual(["승리, 하이스트, 뜨거운 감자, 12분 전, 트로피 8 오름"]);
    expect(screen.getByLabelText(/^승리/)).toHaveProp("accessible", true);
    expect(screen.queryByTestId("battle-detail")).toBeNull();
  });

  test("면은 승 · 패만 색이고 나머지는 회색이다", async () => {
    for (const [result, color] of [["victory", colors["victory-row"]], ["defeat", colors["defeat-row"]], ["draw", colors.fill], [null, colors.fill]] as const) {
      const { unmount } = await showRow({ result });
      expect(screen.getByTestId("battle")).toHaveStyle({ backgroundColor: color });
      await unmount();
    }
  });

  test("내 수치가 없으면 '–' 없이 빠지고, 0 은 `0/0` 과 `0` 이다", async () => {
    const { unmount } = await showRow();
    expect(written()).toEqual(["승리", "하이스트", "뜨거운 감자", "12분 전", "P11", "+8"]);
    await unmount();
    await showRow({ teams: [[meOf({ stats: [0, 0, 0] })], [playerOf("Kairos")]] });
    expect(written()).toEqual(["승리", "하이스트", "뜨거운 감자", "12분 전", "P11", "+8", "0/0", "0"]);
  });

  test("변동이 없으면 '–', 0 이면 0 이다", async () => {
    const { unmount } = await showRow({ trophyChange: null });
    expect(written().at(-1)).toBe("–");
    await unmount();
    await showRow({ trophyChange: 0 });
    expect(written().at(-1)).toBe("0");
  });

  test("내 태그가 팀에 없거나 모르는 브롤러면 초상 · 파워 · 별이 없다", async () => {
    for (const team of [[playerOf("Kairos")], [meOf({ brawler: null })]]) {
      const { unmount } = await showRow({ starPlayerTag: ME, teams: [team, [playerOf("루미")]] });
      expect(written()).toEqual(["승리", "하이스트", "뜨거운 감자", "12분 전", "+8"]);
      expect(pictures()).toEqual([]);
      expect(screen.queryByTestId("star-player")).toBeNull();
      await unmount();
    }
  });

  test("별은 내가 스타플레이어인 전투에만 있다", async () => {
    const { unmount } = await showRow({ starPlayerTag: ME });
    expect(screen.getByTestId("star-player")).toBeOnTheScreen();
    await unmount();
    await showRow({ starPlayerTag: "#Kairos" });
    expect(screen.queryByTestId("star-player")).toBeNull();
  });

  test("트로피전에는 유형 칩이 없다", async () => {
    const { unmount } = await showRow({ type: "SOLO_RANKED" });
    expect(written().slice(0, 5)).toEqual(["승리", "하이스트", "뜨거운 감자", "경쟁전", "12분 전"]);
    // 결과 색 면 위의 칩은 흰색이다
    expect(screen.getByText("경쟁전").parent).toHaveStyle({ backgroundColor: colors.surface });
    await unmount();
    await showRow({ type: "RANKED" });
    expect(written().slice(0, 4)).toEqual(["승리", "하이스트", "뜨거운 감자", "12분 전"]);
  });

  test("결과와 이벤트가 없으면 그 글자를 두지 않고, 순위형은 인원으로 끝난다", async () => {
    const { unmount } = await showRow({ result: null, event: null, mode: "UNKNOWN" });
    expect(written()).toEqual(["알 수 없음", "12분 전", "P11", "+8"]);
    await unmount();
    await showRow(rankedOf([[meOf()], [playerOf("Kairos")]]));
    expect(written()).toEqual(["#1", "하이스트", "뜨거운 감자", "12분 전", "P11", "+8", "솔로 · 2명"]);
  });
});

describe("결과형", () => {
  const headings = () => screen.getAllByRole("heading").map(({ props }) => props["aria-label"] ?? props.accessibilityLabel);

  test("상대 팀의 결과는 내 결과를 뒤집은 것이고, 결과가 없으면 팀 이름뿐이다", async () => {
    for (const [result, names] of [
      ["defeat", ["우리 팀 패배", "상대 팀 승리"]],
      ["victory", ["우리 팀 승리", "상대 팀 패배"]],
      ["draw", ["우리 팀 무승부", "상대 팀 무승부"]],
      [null, ["우리 팀", "상대 팀"]],
    ] as const) {
      const { unmount } = await show({ result });
      expect(headings()).toEqual(names);
      expect(screen.getAllByRole("heading").map((heading) => written(heading).join(" "))).toEqual(names);
      await unmount();
    }
  });

  test("한 명이라도 수치가 있으면 두 팀에 열이 있고 없는 사람만 '–' 다", async () => {
    await show({ teams: [[meOf({ trophies: 812 }), playerOf("다람쥐", { trophies: 760 })], [playerOf("Kairos", { stats: [7, 2, 33120], trophies: 840 })]] });
    expect(columnTitles()).toEqual([["플레이어", "K/D", "피해", "트로피"], ["플레이어", "K/D", "피해", "트로피"]]);
    expect(written(line("나"))).toEqual(["나", "콜트", POWER, "–", "–", "812"]);
    expect(written(line("다람쥐"))).toEqual(["다람쥐", "콜트", POWER, "–", "–", "760"]);
    expect(written(line("Kairos"))).toEqual(["Kairos", "콜트", POWER, "7/2", "33.1K", "840"]);
    // 열 제목은 읽지 않는다. 줄의 문장이 이름을 붙여 읽는다
    expect(spoken(detail())).toEqual([
      "우리 팀 승리",
      "나, 콜트 파워 11, 처치 · 사망 · 피해량 기록 없음, 트로피 812",
      "다람쥐, 콜트 파워 11, 처치 · 사망 · 피해량 기록 없음, 트로피 760",
      "상대 팀 패배",
      "Kairos, 콜트 파워 11, 처치 7, 사망 2, 피해량 33,120, 트로피 840",
    ]);
  });

  test("아무도 없으면 열이 없다", async () => {
    await show({ teams: [[meOf({ trophies: 812 })], [playerOf("Kairos", { trophies: 840 })]] });
    expect(columnTitles()).toEqual([["플레이어", "트로피"], ["플레이어", "트로피"]]);
    expect(written(line("Kairos"))).toEqual(["Kairos", "콜트", POWER, "840"]);
    expect(spoken(line("Kairos"))).toEqual(["Kairos, 콜트 파워 11, 트로피 840"]);
  });

  test("막대는 두 팀의 최댓값이 가득이고, 모두 0 이면 막대만 없다", async () => {
    const teams = (mine: number, enemy: number) => ({ teams: [[meOf({ stats: [1, 1, mine] })], [playerOf("Kairos", { stats: [1, 1, enemy] })]] });
    const { unmount } = await show(teams(10_000, 40_000));
    const bars = screen.getAllByTestId("damage-bar");
    expect(bars.map((bar) => styleOf(bar.children[0] as Host).width)).toEqual(["25%", "100%"]);
    // 내 줄은 면이 fill 이라 막대의 바탕이 한 단계 진하다
    expect(bars.map((bar) => styleOf(bar).backgroundColor)).toEqual([colors["fill-hover"], colors.fill]);
    await unmount();
    await show(teams(0, 0));
    expect(screen.queryAllByTestId("damage-bar")).toEqual([]);
    expect(written(line("Kairos"))).toEqual(["Kairos", "콜트", POWER, "1/1", "0", "–"]);
  });

  test("한 팀에만 밴이 있으면 그 팀에만 밴 줄이 있다", async () => {
    await show({ teams: [[meOf()], [playerOf("Kairos", { ban: "팸" })]] });
    const bans = screen.getAllByRole("img");
    expect(bans).toHaveLength(1);
    expect(bans[0]).toHaveAccessibleName("밴 팸");
    expect(bans[0]!.parent).toBe(screen.getByRole("heading", { name: "상대 팀 패배" }).parent);
  });

  test("겹친 밴을 묶지 않고, 친선에도 있다", async () => {
    await show({ type: "FRIENDLY", teams: [[meOf({ ban: "모티스" }), playerOf("다람쥐", { ban: "모티스" }), playerOf("모래성", { ban: "크로우" })], [playerOf("Kairos")]] });
    const bans = screen.getByRole("img", { name: "밴 모티스, 모티스, 크로우" });
    expect(pictures(bans)).toHaveLength(3);
  });

  test("경쟁전의 끝 열은 랭크, 나머지는 트로피이고 없으면 '–' 다", async () => {
    const teams = [[meOf({ rankedRank: "MASTERS_2", trophies: 812 })], [playerOf("Kairos")]];
    const { unmount } = await show({ type: "SOLO_RANKED", teams });
    expect(columnTitles()).toEqual([["플레이어", "랭크"], ["플레이어", "랭크"]]);
    expect(written(line("나"))).toEqual(["나", "콜트", POWER]);
    expect(pictures(line("나")).at(-1)!.props.source).toEqual([expect.objectContaining(GAME_ART["/assets/ranked/masters_2.png"] as object)]);
    expect(spoken(line("나"))).toEqual(["나, 콜트 파워 11, 랭크 마스터 II"]);
    expect(written(line("Kairos"))).toEqual(["Kairos", "콜트", POWER, "–"]);
    expect(spoken(line("Kairos"))).toEqual(["Kairos, 콜트 파워 11, 랭크 기록 없음"]);
    await unmount();
    await show({ type: "CHALLENGE", teams });
    expect(columnTitles()).toEqual([["플레이어", "트로피"], ["플레이어", "트로피"]]);
    expect(written(line("나")).at(-1)).toBe("812");
    expect(written(line("Kairos")).at(-1)).toBe("–");
    expect(spoken(line("Kairos"))).toEqual(["Kairos, 콜트 파워 11, 트로피 기록 없음"]);
  });

  test("모르는 브롤러의 작은 줄은 파워뿐이다", async () => {
    await show({ starPlayerTag: "#Kairos", teams: [[meOf()], [playerOf("Kairos", { brawler: null, trophies: 840 })]] });
    // 핀의 자리에 플레이어의 첫 글자를 두지 않는다
    expect(written(line("Kairos")).filter(Boolean)).toEqual(["Kairos", "P11", "840"]);
    expect(line("Kairos").queryAll(({ props }) => props.testID === "star-player")).toHaveLength(1);
  });

  test("숫자 열은 1.3배에서 50 · 51 · 51 이다", async () => {
    Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
    await show({ teams: [[meOf({ stats: [3, 4, 21880], trophies: 812 })], [playerOf("Kairos")]] });
    const widths = (row: Host) => (row.children as Host[]).slice(1).map((cell) => styleOf(cell).width);
    expect(widths(screen.getAllByText("플레이어", { includeHiddenElements: true })[0]!.parent!.parent!)).toEqual([50, 51, 51]);
    expect(widths(line("나"))).toEqual([50, 51, 51]);
  });
});

describe("순위형", () => {
  const DUOS = [
    [playerOf("Kairos", { trophies: 812 }), playerOf("루미", { trophies: 790 })],
    [meOf({ trophies: 768 }), playerOf("도토리", { trophies: 731 })],
    [playerOf("모래성", { trophies: 688 }), playerOf("밤하늘", { trophies: 760 })],
  ];

  test("순위마다 카드 하나이고 내 카드만 면이 있다", async () => {
    await show(rankedOf(DUOS));
    const cards = [["1위, Kairos", "1위, 루미"], ["2위, 나", "2위, 도토리"], ["3위, 모래성", "3위, 밤하늘"]].map(([first, second]) => {
      const card = line(first!).parent!;
      expect(line(second!).parent).toBe(card);
      return card;
    });
    expect(new Set(cards).size).toBe(3);
    expect(cards.map((card) => styleOf(card).backgroundColor)).toEqual([undefined, colors.surface, undefined]);
    // 혼자 남은 끝 카드도 반 칸이다
    expect(cards[2]!.parent!.children).toHaveLength(2);
    // 카드가 네이티브에 없으면 안드로이드의 읽기 도구가 나란한 두 카드의 사람을 번갈아 읽는다
    for (const card of cards) expect(card).toHaveProp("collapsable", false);
  });

  test("듀오는 `#n` 이 첫 사람에만 보이고 둘 다 순위로 읽힌다", async () => {
    await show(rankedOf(DUOS));
    expect(written(line("1위, Kairos"))).toEqual(["#1", "Kairos", "콜트", POWER, "812"]);
    expect(written(line("1위, 루미"))).toEqual(["루미", "콜트", POWER, "790"]);
    expect(spoken(detail())).toEqual([
      "1위, Kairos, 콜트 파워 11, 트로피 812",
      "1위, 루미, 콜트 파워 11, 트로피 790",
      "2위, 나, 콜트 파워 11, 트로피 768",
      "2위, 도토리, 콜트 파워 11, 트로피 731",
      "3위, 모래성, 콜트 파워 11, 트로피 688",
      "3위, 밤하늘, 콜트 파워 11, 트로피 760",
    ]);
  });

  test("트로피가 없으면 아무것도 두지 않는다", async () => {
    await show(rankedOf([[meOf({ trophies: 0 })], [playerOf("Kairos")]]));
    expect(written(line("1위, 나"))).toEqual(["#1", "나", "콜트", POWER, "0"]);
    expect(pictures(line("1위, 나"))).toHaveLength(2);
    expect(written(line("2위, Kairos"))).toEqual(["#2", "Kairos", "콜트", POWER]);
    expect(pictures(line("2위, Kairos"))).toHaveLength(1);
    expect(spoken(line("2위, Kairos"))).toEqual(["2위, Kairos, 콜트 파워 11"]);
  });
});

describe("사람", () => {
  test("다른 사람을 누르면 그 태그로 부르고 줄은 접히지 않는다", async () => {
    const { unmount } = await show();
    await fireEvent.press(screen.getByRole("link", { name: /^Kairos/ }));
    await unmount();
    await show(rankedOf([[meOf(), playerOf("루미")], [playerOf("Kairos")]]));
    await fireEvent.press(screen.getByRole("link", { name: /^1위, 루미/ }));
    expect(onPressPlayer.mock.calls).toEqual([["#Kairos"], ["#루미"]]);
    expect(onToggle).not.toHaveBeenCalled();
  });

  test("누르는 동안 누른 것만 바탕이 바뀐다", async () => {
    await show();
    const row = screen.getByRole("button");
    const kairos = screen.getByRole("link", { name: /^Kairos/ });
    const hold = (pressed: Host) => fireEvent(pressed, "responderGrant", { persist: () => undefined, nativeEvent: {} });
    await hold(kairos);
    expect([row, kairos].map((it) => styleOf(it).backgroundColor)).toEqual([undefined, colors["surface-hover"]]);
    await hold(row);
    expect(row).toHaveStyle({ backgroundColor: colors["surface-hover"] });
  });

  test("나는 링크가 아니다. 듀얼은 세 줄 모두 나다", async () => {
    const brawlers = ["콜트", "팸", "불"];
    const { unmount } = await show({ mode: "DUELS", event: null, teams: [brawlers.map((brawler) => meOf({ brawler })), brawlers.map((brawler) => playerOf("Kairos", { brawler }))] });
    const enemies = screen.getAllByRole("link");
    expect(enemies.flatMap(spoken)).toEqual(brawlers.map((brawler) => `Kairos, ${brawler} 파워 11, 트로피 기록 없음`));
    // 면은 내 줄에만 있다
    for (const one of enemies) expect(styleOf(one).backgroundColor).toBeUndefined();
    const mine = screen.getAllByLabelText(/^나, /);
    expect(mine).toHaveLength(3);
    for (const one of mine) {
      expect(one).toHaveProp("accessible", true);
      expect(one.props.role).toBeUndefined();
      expect(one).toHaveStyle({ backgroundColor: colors.fill });
    }
    await unmount();
    await show(rankedOf([[meOf()], [playerOf("Kairos")]]));
    expect(screen.getAllByRole("link")).toEqual([line("2위, Kairos")]);
  });

  test("안의 핀과 글자는 따로 읽히지 않는다", async () => {
    const stats: Stats = [3, 4, 21880];
    for (const battle of [
      { starPlayerTag: "#Kairos", teams: [[meOf({ stats })], [playerOf("Kairos", { stats, trophies: 840 })]] },
      rankedOf([[meOf()], [playerOf("Kairos", { trophies: 840 })]]),
    ]) {
      const { unmount } = await show(battle);
      expect(screen.queryAllByRole("img")).toEqual([]);
      for (const one of [screen.getByRole("button"), ...screen.getAllByRole("link"), ...screen.getAllByLabelText(/^(1위, )?나, /)]) {
        expect(one.queryAll(({ props }) => props.accessible || !!props.role)).toEqual([]);
      }
      await unmount();
    }
  });
});
