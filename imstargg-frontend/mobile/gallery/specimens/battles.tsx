import type { ReactNode } from "react";
import { View } from "react-native";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import type { ModeBattleSummary, RecentBattleSummary } from "@/domains/battle/summary";
import type { Brawler } from "@/domains/brawler/model";
import type { RankedRank } from "@/domains/enums/rankedRank";
import type { EventModeKey } from "@/domains/event/modeKey";
import { space } from "~/ds/tokens";
import { BattleRow } from "~/screens/player/battles/BattleRow";
import { toBattleRows } from "~/screens/player/battles/battleRows";
import { LoadingBattles } from "~/screens/player/battles/LoadingBattles";
import { ModeWinRates } from "~/screens/player/battles/ModeWinRates";
import { RecentSummary } from "~/screens/player/battles/RecentSummary";

/** 카드는 좌우 여백 안의 폭을 다 쓴다. */
const Wide = ({ children }: { children: ReactNode }) => <View style={{ width: "100%" }}>{children}</View>;

const SUMMARY: RecentBattleSummary = {
  counted: 25,
  victories: 15,
  draws: 0,
  defeats: 10,
  winRate: 0.6,
  trophyChange: 84,
  topBrawlers: [],
  roles: [
    { role: "TANK", counted: 3 },
    { role: "DAMAGE_DEALER", counted: 10 },
    { role: "ASSASSIN", counted: 2 },
    { role: "MARKSMAN", counted: 3 },
    { role: "ARTILLERY", counted: 0 },
    { role: "CONTROLLER", counted: 1 },
    { role: "SUPPORT", counted: 6 },
  ],
};
/** 제목 줄이 가장 긴 요약. */
const DRAWS: RecentBattleSummary = { ...SUMMARY, victories: 10, draws: 5, winRate: 0.5, trophyChange: -128 };

export const RECENT_SUMMARY: Record<string, ReactNode> = {
  all: <Wide><RecentSummary summary={SUMMARY} /></Wide>,
  draws: <Wide><RecentSummary summary={DRAWS} /></Wide>,
};

const modeOf = (icon: number, name: string, colorKey: EventModeKey, counted: number, victories: number): ModeBattleSummary => ({
  key: String(icon),
  name,
  colorKey,
  iconUrl: `https://cdn.imstargg.com/event/mode/icon/${icon}.webp`,
  counted,
  victories,
  draws: 0,
  defeats: counted - victories,
  winRate: victories / counted,
});
const MODES = [
  modeOf(2, "하이스트", "heist", 6, 4),
  modeOf(0, "젬그랩", "gem-grab", 6, 4),
  modeOf(6, "솔로 쇼다운", "showdown", 5, 3),
  modeOf(5, "브롤볼", "brawl-ball", 3, 2),
  modeOf(20, "녹아웃", "knockout", 2, 1),
];

export const MODE_WIN_RATES: Record<string, ReactNode> = {
  all: <Wide><ModeWinRates summary={{ modes: MODES, rest: { modes: 3, counted: 3 } }} /></Wide>,
};

export const LOADING_BATTLES: Record<string, ReactNode> = {
  all: <Wide><View style={{ gap: space[16] }}><LoadingBattles /></View></Wide>,
};

const ME = "#88J8Q9RPV";
const NOW = Date.parse("2026-12-06T12:00:00Z");
const MINUTE = 60_000;

const brawlerOf = (id: number, name: string, rarity: Brawler["rarity"] = "EPIC"): Brawler => ({
  id,
  name,
  rarity,
  role: "TANK",
  portraitImageUrl: `https://cdn.imstargg.com/brawler/portrait/${id}.webp`,
  pinImageUrl: `https://cdn.imstargg.com/brawler/pin/${id}.webp`,
});
const SHELLY = brawlerOf(16000000, "쉘리", "STARTING_BRAWLER");
const COLT = brawlerOf(16000001, "콜트", "RARE");
const BULL = brawlerOf(16000002, "불");
const BROCK = brawlerOf(16000003, "브록");
const EL_PRIMO = brawlerOf(16000010, "엘 프리모");
const MORTIS = brawlerOf(16000011, "모티스");
const CROW = brawlerOf(16000012, "크로우");
const PAM = brawlerOf(16000016, "팸");
const DARRYL = brawlerOf(16000018, "대릴");
const FRANK = brawlerOf(16000020, "프랭크");
const ROSA = brawlerOf(16000024, "로사");
const SANDY = brawlerOf(16000028, "샌디");
const EMZ = brawlerOf(16000030, "엠즈");
const GALE = brawlerOf(16000035, "게일");
const BYRON = brawlerOf(16000042, "바이런");
const EDGAR = brawlerOf(16000043, "에드거");

type BattleValues = {
  /** 트로피나 경쟁전의 랭크. */
  last?: number | RankedRank;
  /** 처치 · 사망 · 피해량. */
  stats?: [kills: number, deaths: number, damageDealt: number];
  ban?: Brawler;
};
const tagOf = (name: string) => (name === "HelloWorld" ? ME : `#${name}`);
const playerOf = (name: string, brawler: Brawler, power: number, { last, stats, ban }: BattleValues = {}): BattlePlayer => ({
  tag: tagOf(name),
  name,
  rankedRank: typeof last === "string" ? last : null,
  brawler: { brawler, power, trophies: typeof last === "number" ? last : null, trophyChange: null },
  stats: stats ? { kills: stats[0], deaths: stats[1], damageDealt: stats[2] } : null,
  bannedBrawler: ban ?? null,
});

type RowValues = { modeName: string; mapName: string; minutesAgo: number; star?: string; open?: boolean } & Pick<Battle, "teams"> & Partial<Battle>;
/** 전투 목록의 줄은 카드 안에서 좌우 8 을 비운다. */
function row({ modeName, mapName, minutesAgo, star, open = false, ...battle }: RowValues): ReactNode {
  const [item] = toBattleRows(
    [
      {
        content: [
          {
            battleTime: new Date(NOW - minutesAgo * MINUTE).toISOString(),
            event: { id: 15000000, modeId: null, modeColorKey: null, modeName, modeIconUrl: null, mapName },
            mode: "UNKNOWN",
            type: "RANKED",
            result: null,
            duration: null,
            starPlayerTag: star ? tagOf(star) : null,
            rank: null,
            trophyChange: null,
            resultType: battle.rank ? "RANK" : "RESULT",
            ...battle,
          },
        ],
        hasNext: false,
      },
    ],
    ME,
  );
  return (
    <View style={{ alignSelf: "stretch", marginHorizontal: space[8] }}>
      <BattleRow item={item!} now={NOW} open={open} onToggle={() => undefined} onPressPlayer={() => undefined} />
    </View>
  );
}

export const BATTLE_ROW: Record<string, ReactNode> = {
  victory: row({
    modeName: "하이스트",
    mapName: "뜨거운 감자",
    minutesAgo: 12,
    result: "victory",
    star: "HelloWorld",
    trophyChange: 8,
    teams: [[playerOf("HelloWorld", COLT, 11, { stats: [6, 2, 58_340] })], [playerOf("Kairos", FRANK, 11)]],
  }),
  "defeat-open": row({
    modeName: "젬그랩",
    mapName: "암석 광산",
    minutesAgo: 18,
    result: "defeat",
    star: "Kairos",
    trophyChange: -6,
    teams: [
      [
        playerOf("HelloWorld", PAM, 11, { last: 812, stats: [3, 4, 21_880] }),
        playerOf("다람쥐", GALE, 11, { last: 760, stats: [2, 5, 18_240] }),
        playerOf("모래성", SANDY, 10, { last: 705, stats: [4, 3, 24_510] }),
      ],
      [
        playerOf("Kairos", FRANK, 11, { last: 840, stats: [7, 2, 33_120] }),
        playerOf("루미", BYRON, 11, { last: 798, stats: [5, 1, 15_060] }),
        playerOf("초코칩", EMZ, 9, { last: 690, stats: [3, 3, 19_770] }),
      ],
    ],
    open: true,
  }),
  "ranked-open": row({
    modeName: "브롤볼",
    mapName: "핀볼 드림",
    minutesAgo: 25,
    type: "SOLO_RANKED",
    result: "victory",
    star: "하늘다람쥐",
    teams: [
      [
        playerOf("HelloWorld", FRANK, 11, { last: "MASTERS_2", stats: [5, 2, 27_430], ban: MORTIS }),
        playerOf("하늘다람쥐", BULL, 11, { last: "MASTERS_3", stats: [4, 3, 25_910], ban: MORTIS }),
        playerOf("ZeroCool", EL_PRIMO, 11, { last: "MASTERS_2", stats: [3, 2, 20_150], ban: CROW }),
      ],
      [
        playerOf("Moonlit", SHELLY, 11, { last: "MASTERS_3", stats: [3, 4, 22_780], ban: COLT }),
        playerOf("감자튀김", DARRYL, 11, { last: "MASTERS_2", stats: [2, 4, 18_330], ban: PAM }),
        playerOf("젬수집가", GALE, 10, { last: "MASTERS_2", stats: [1, 3, 12_960], ban: BYRON }),
      ],
    ],
    open: true,
  }),
  "solo-open": row({
    modeName: "솔로 쇼다운",
    mapName: "플라잉 판타지",
    minutesAgo: 31,
    rank: 2,
    trophyChange: 7,
    teams: [
      [playerOf("Kairos", BULL, 11, { last: 812 })],
      [playerOf("HelloWorld", SHELLY, 10, { last: 768 })],
      [playerOf("루미", EDGAR, 11, { last: 790 })],
      [playerOf("별빛토끼", EL_PRIMO, 11, { last: 745 })],
      [playerOf("초코칩", DARRYL, 10, { last: 702 })],
      [playerOf("NightOwl", ROSA, 11, { last: 820 })],
      [playerOf("다람쥐", FRANK, 9, { last: 655 })],
      [playerOf("도토리", COLT, 11, { last: 731 })],
      [playerOf("모래성", BROCK, 10, { last: 688 })],
      [playerOf("밤하늘", CROW, 11, { last: 760 })],
    ],
    open: true,
  }),
  // 다섯 팀이라 끝의 카드는 혼자 선다. 트로피가 없는 사람도 있다
  "duo-open": row({
    modeName: "듀오 쇼다운",
    mapName: "플라잉 판타지",
    minutesAgo: 44,
    rank: 3,
    trophyChange: 0,
    teams: [
      [playerOf("Kairos", BULL, 11, { last: 1_248 }), playerOf("루미", EDGAR, 11, { last: 790 })],
      [playerOf("별빛토끼", EL_PRIMO, 11, { last: 1_045 }), playerOf("초코칩", DARRYL, 10)],
      [playerOf("HelloWorld", COLT, 11, { last: 768 }), playerOf("도토리", SHELLY, 10, { last: 731 })],
      [playerOf("다람쥐", FRANK, 9, { last: 655 }), playerOf("NightOwl", ROSA, 11, { last: 820 })],
      [playerOf("모래성", BROCK, 10, { last: 688 }), playerOf("밤하늘", CROW, 11, { last: 760 })],
    ],
    open: true,
  }),
  "duel-open": row({
    modeName: "듀얼",
    mapName: "벨스 락",
    minutesAgo: 52,
    result: "victory",
    trophyChange: 12,
    teams: [
      [playerOf("HelloWorld", COLT, 11, { last: 768 }), playerOf("HelloWorld", PAM, 11, { last: 812 }), playerOf("HelloWorld", SHELLY, 10, { last: 1_248 })],
      [playerOf("Moonlit", GALE, 11, { last: 790 }), playerOf("Moonlit", EMZ, 9), playerOf("Moonlit", MORTIS, 11, { last: 745 })],
    ],
    open: true,
  }),
  longest: row({
    modeName: "바스켓 브롤",
    mapName: "플라잉 판타지",
    minutesAgo: 23 * 60,
    type: "CHAMPIONSHIP_CHALLENGE",
    result: "draw",
    star: "HelloWorld",
    trophyChange: -10,
    teams: [[playerOf("HelloWorld", COLT, 11, { stats: [12, 10, 329_000] })], [playerOf("Kairos", FRANK, 11)]],
  }),
};
