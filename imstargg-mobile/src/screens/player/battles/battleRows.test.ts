import type { Battle, BattlePlayer, BattlePlayerStats } from "@/domains/battle/model";
import type { TeamPlayer } from "@/domains/battle/teams";
import type { Brawler } from "@/domains/brawler/model";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { RESULT_NAMES, battleLabel, playerLabel, resultText, spokenRank, spokenTrophies, toBattleRows } from "./battleRows";

const ME = "#88J8Q9RPV";
const OTHER = "#2PQ9L8YV";
const TIME = "2026-12-06T11:48:00Z";

type PlayerOptions = {
  tag?: string;
  /** null 이면 모르는 브롤러다. */
  brawler?: string | null;
  power?: number;
  trophies?: number;
  trophyChange?: number;
  /** 처치 · 사망 · 피해량. */
  stats?: [number, number, number];
  rankedRank?: RankedRank;
};
const brawlerOf = (name: string): Brawler => ({ id: 16000001, name, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null });
const statsOf = ([kills, deaths, damageDealt]: [number, number, number]): BattlePlayerStats => ({ kills, deaths, damageDealt });
const playerOf = (name: string, { tag = OTHER, brawler = "콜트", power = 11, trophies, trophyChange, stats, rankedRank }: PlayerOptions = {}): BattlePlayer => ({
  tag,
  name,
  rankedRank: rankedRank ?? null,
  brawler: { brawler: brawler === null ? null : brawlerOf(brawler), power, trophies: trophies ?? null, trophyChange: trophyChange ?? null },
  stats: stats ? statsOf(stats) : null,
  bannedBrawler: null,
});
const meOf = (options: PlayerOptions = {}) => playerOf("HelloWorld", { ...options, tag: ME });

const eventOf = (modeName: string | null, mapName: string): Battle["event"] => ({ id: 15000007, modeId: null, modeColorKey: null, modeName, modeIconUrl: null, mapName });
const battleOf = (over: Partial<Battle> = {}): Battle => ({
  battleTime: TIME,
  event: eventOf("하이스트", "뜨거운 감자"),
  mode: "HEIST",
  type: "RANKED",
  result: "victory",
  duration: 100,
  starPlayerTag: null,
  rank: null,
  trophyChange: null,
  teams: [[meOf()], [playerOf("Kairos")]],
  resultType: "RESULT",
  ...over,
});

const pageOf = (...content: Battle[]) => ({ content, hasNext: true });
const keysOf = (...pages: ReturnType<typeof pageOf>[]) => toBattleRows(pages, ME).map(({ key }) => key);
const rowOf = (over?: Partial<Battle>) => toBattleRows([pageOf(battleOf(over))], ME)[0]!;
const labelOf = (over?: Partial<Battle>, timeAgo = "12분 전") => battleLabel(rowOf(over), timeAgo);

const LATER = "2026-12-06T11:42:00Z";

test("같은 시각의 두 전투는 열쇠가 다르다", () => {
  expect(keysOf(pageOf(battleOf(), battleOf(), battleOf({ battleTime: LATER }), battleOf()))).toEqual([TIME, `${TIME}#1`, LATER, `${TIME}#2`]);
});

test("쪽을 이어도 앞 줄의 열쇠는 그대로다", () => {
  const first = pageOf(battleOf(), battleOf({ battleTime: LATER }));
  expect(keysOf(first)).toEqual([TIME, LATER]);
  const another = battleOf({ battleTime: LATER, teams: [[meOf()], [playerOf("루미", { tag: "#8QYL2J" })]] });
  expect(keysOf(first, pageOf(another))).toEqual([TIME, LATER, `${LATER}#1`]);
});

// 보는 사이 새 전투가 붙으면 다음 쪽이 그만큼 앞에서 시작한다
test("앞 쪽에 있던 전투가 다음 쪽에 또 오면 한 번만 보인다", () => {
  const first = pageOf(battleOf(), battleOf({ battleTime: LATER }));
  const last = "2026-12-06T11:30:00Z";
  expect(keysOf(first, pageOf(battleOf({ battleTime: LATER }), battleOf({ battleTime: last })))).toEqual([TIME, LATER, last]);
});

test("이벤트가 없으면 전투 모드의 이름이고, 모르면 알 수 없음이다", () => {
  expect(rowOf({ mode: "GEM_GRAB" }).mode).toBe("하이스트");
  expect(rowOf({ mode: "GEM_GRAB", event: eventOf(null, "뜨거운 감자") }).mode).toBe("젬그랩");
  expect(rowOf({ mode: "GEM_GRAB", event: null }).mode).toBe("젬그랩");
  expect(rowOf({ mode: "UNKNOWN", event: null }).mode).toBe("알 수 없음");
});

test("승패 · 순위형 · 경쟁전을 한 문장으로 읽는다", () => {
  const versus: Partial<Battle> = { starPlayerTag: ME, trophyChange: 8, teams: [[meOf({ stats: [6, 2, 58340] })], [playerOf("Kairos")]] };
  expect(rowOf(versus)).toMatchObject({ type: null, teamCount: null });
  expect(labelOf(versus)).toBe("승리, 하이스트, 뜨거운 감자, 12분 전, 콜트 파워 11, 스타플레이어, 트로피 8 오름, 처치 6, 사망 2, 피해량 58,340");

  const others = Array.from({ length: 9 }, (_, i) => [playerOf(`상대 ${i}`)]);
  const ranks: Partial<Battle> = {
    event: eventOf("솔로 쇼다운", "플라잉 판타지"),
    mode: "SOLO_SHOWDOWN",
    result: null,
    rank: 2,
    trophyChange: 7,
    teams: [others[0]!, [meOf({ brawler: "쉘리", power: 10 })], ...others.slice(1)],
    resultType: "RANK",
  };
  expect(rowOf(ranks).teamCount).toBe("솔로 · 10명");
  expect(labelOf(ranks, "31분 전")).toBe("2위, 솔로 쇼다운, 플라잉 판타지, 31분 전, 쉘리 파워 10, 트로피 7 오름, 솔로, 10명");

  expect(labelOf({ type: "SOLO_RANKED", result: "defeat", teams: [[meOf({ brawler: "프랭크", stats: [5, 2, 27430] })], [playerOf("Kairos")]] }, "25분 전")).toBe(
    "패배, 하이스트, 뜨거운 감자, 경쟁전, 25분 전, 프랭크 파워 11, 트로피 기록 없음, 처치 5, 사망 2, 피해량 27,430",
  );
});

test("결과가 없으면 모드부터 읽는다", () => {
  expect(labelOf({ mode: "UNKNOWN", event: null, type: null, result: null }, "3분 전")).toBe("알 수 없음, 3분 전, 콜트 파워 11, 트로피 기록 없음");
});

test("내 태그가 팀에 없거나 모르는 브롤러면 브롤러와 별을 읽지 않는다", () => {
  const shared = { starPlayerTag: ME, trophyChange: 8 };
  expect(labelOf({ ...shared, teams: [[playerOf("Kairos")], [playerOf("루미")]] })).toBe("승리, 하이스트, 뜨거운 감자, 12분 전, 트로피 8 오름");
  // 전투 수치는 브롤러를 몰라도 있다
  expect(labelOf({ ...shared, teams: [[meOf({ brawler: null, stats: [6, 2, 58340] })], [playerOf("Kairos")]] })).toBe(
    "승리, 하이스트, 뜨거운 감자, 12분 전, 트로피 8 오름, 처치 6, 사망 2, 피해량 58,340",
  );
});

test("변동 0 은 '그대로', null 은 '기록 없음' 이다", () => {
  const changeOf = (trophyChange: number | null) => labelOf({ trophyChange }).split(", ").at(-1);
  expect([8, -6, 0, null].map(changeOf)).toEqual(["트로피 8 오름", "트로피 6 내림", "트로피 그대로", "트로피 기록 없음"]);
});

test("수치 0 은 '처치 0' 으로 읽고, 묶음이 없으면 뺀다", () => {
  const spoken = (stats?: [number, number, number]) => labelOf({ trophyChange: 8, teams: [[meOf({ stats })], [playerOf("Kairos")]] }).split("트로피 8 오름")[1];
  expect(spoken([0, 0, 0])).toBe(", 처치 0, 사망 0, 피해량 0");
  expect(spoken()).toBe("");
});

test("듀얼의 변동은 세 브롤러의 합이다", () => {
  const duel: Partial<Battle> = {
    event: null,
    mode: "DUELS",
    teams: [
      [meOf({ trophyChange: 5 }), meOf({ brawler: "팸", trophyChange: -2 }), meOf({ brawler: "불", trophyChange: 4 })],
      [playerOf("Kairos", { trophyChange: -9 })],
    ],
  };
  expect(rowOf(duel).trophyChange).toBe(7);
  // 브롤러는 첫 줄의 것이다
  expect(labelOf(duel)).toBe("승리, 듀얼, 12분 전, 콜트 파워 11, 트로피 7 오름");
});

test("순위의 글은 `#2` 이고 읽는 말은 2위다", () => {
  expect(resultText({ type: "rank", rank: 2 })).toBe("#2");
  expect(labelOf({ result: null, rank: 2, resultType: "RANK" })).toMatch(/^2위, 하이스트, /);
  for (const type of ["victory", "defeat", "draw"] as const) {
    expect(resultText({ type })).toBe(RESULT_NAMES[type]);
    expect(labelOf({ result: type }).split(", ")[0]).toBe(RESULT_NAMES[type]);
  }
  expect(Object.values(RESULT_NAMES)).toEqual(["승리", "패배", "무승부"]);
});

const teamPlayerOf = (player: BattlePlayer, star = false): TeamPlayer => ({ player, me: false, star, damageRatio: null });

test("수치 열이 있을 때만 기록 없음을 읽는다", () => {
  const withStats = teamPlayerOf(playerOf("다람쥐", { brawler: "게일", stats: [2, 5, 18240] }));
  const without = teamPlayerOf(playerOf("모래성", { brawler: null, power: 10 }), true);
  expect(playerLabel(withStats, { statsShown: true, last: "트로피 760" })).toBe("다람쥐, 게일 파워 11, 처치 2, 사망 5, 피해량 18,240, 트로피 760");
  expect(playerLabel(without, { statsShown: true, last: "랭크 마스터 II" })).toBe("모래성, 파워 10, 스타플레이어, 처치 · 사망 · 피해량 기록 없음, 랭크 마스터 II");
  expect(playerLabel(without, { statsShown: false, last: null })).toBe("모래성, 파워 10, 스타플레이어");
  // 순위 카드에는 수치 열이 없다
  expect(playerLabel(withStats, { rank: 1, last: "트로피 812" })).toBe("1위, 다람쥐, 게일 파워 11, 트로피 812");
});

test("랭크와 트로피가 없으면 기록 없음이다", () => {
  expect(spokenTrophies(playerOf("루미"))).toBe("트로피 기록 없음");
  expect(spokenTrophies(playerOf("루미", { trophies: 0 }))).toBe("트로피 0");
  expect(spokenTrophies(playerOf("루미", { trophies: 1248 }))).toBe("트로피 1,248");
  expect(spokenRank(playerOf("루미"))).toBe("랭크 기록 없음");
  expect(spokenRank(playerOf("루미", { rankedRank: "MASTERS_2" }))).toBe("랭크 마스터 II");
});
