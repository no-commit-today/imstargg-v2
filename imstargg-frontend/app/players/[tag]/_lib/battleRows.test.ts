import { describe, expect, it } from "vitest";
import type { Battle, BattlePlayer, BattlePlayerStats } from "@/domains/battle/model";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { formatDuration, toBattleRow } from "./battleRows";

const ME = "#2LYV0CGPJ";

interface PlayerOptions {
  power?: number;
  trophies?: number | null;
  trophyChange?: number;
  rank?: RankedRank | null;
  /** 처치 · 사망 · 피해량 */
  stats?: [number, number, number];
  ban?: [number, string];
}

const toStats = ([kills, deaths, damageDealt]: [number, number, number]): BattlePlayerStats => ({ kills, deaths, damageDealt });
const toBrawler = ([id, name]: [number, string]) =>
  ({ id, name, rarity: "EPIC", role: "TANK", portraitImageUrl: `portrait/${id}`, pinImageUrl: `pin/${id}` }) as const;

function p(tag: string, name: string, brawler: [number, string], o: PlayerOptions = {}): BattlePlayer {
  return {
    tag,
    name,
    rankedRank: o.rank ?? null,
    brawler: {
      brawler: toBrawler(brawler),
      power: o.power ?? 11,
      trophies: o.trophies === undefined ? 800 : o.trophies,
      trophyChange: o.trophyChange ?? null,
    },
    stats: o.stats ? toStats(o.stats) : null,
    bannedBrawler: o.ban ? toBrawler(o.ban) : null,
  };
}

const ME_P = p("#2lyv0cgpj", "방랑하는고래", [16000016, "팸"], { power: 10, trophies: 812 });
const MATE1 = p("#AAA", "다람쥐", [16000035, "게일"]);
const MATE2 = p("#BBB", "모래성", [16000040, "샌디"]);
const OPP1 = p("#CCC", "Kairos", [16000020, "프랭크"], { trophies: 840 });
const OPP2 = p("#DDD", "루미", [16000042, "바이런"]);
const OPP3 = p("#EEE", "초코칩", [16000030, "엠즈"], { trophies: null });

function battle(o: Partial<Battle>): Battle {
  return {
    battleTime: "2026-12-07T23:00:00.000Z",
    event: { id: 15000007, modeId: 0, modeColorKey: "gem-grab", modeName: "젬그랩", modeIconUrl: "mode/0", mapName: "암석 광산" },
    mode: "GEM_GRAB",
    type: "RANKED",
    result: "defeat",
    duration: 118,
    starPlayerTag: "#CCC",
    rank: null,
    trophyChange: -6,
    teams: [
      [MATE1, ME_P, MATE2],
      [OPP1, OPP2, OPP3],
    ],
    resultType: "RESULT",
    ...o,
  };
}

describe("formatDuration", () => {
  it("분이 있으면 초를 두 자리로, 없으면 초만", () => {
    expect(formatDuration(151)).toBe("2분 31초");
    expect(formatDuration(124)).toBe("2분 04초");
    expect(formatDuration(42)).toBe("42초");
    expect(formatDuration(null)).toBeNull();
  });
});

describe("toBattleRow — 결과형", () => {
  const row = toBattleRow(battle({}), ME);

  it("결과 · 모드(이벤트 모드 번호의 색 키) · 맵 · 소요 시간 · 트로피 변동", () => {
    expect(row.result).toEqual({ type: "defeat" });
    expect(row.mode).toEqual({ name: "젬그랩", key: "gem-grab", iconUrl: "mode/0" });
    expect(row.mapName).toBe("암석 광산");
    expect(row.duration).toBe("1분 58초");
    expect(row.trophyChange).toBe(-6);
    expect(row.typeTag).toBeNull();
  });

  it("내 브롤러는 태그(대소문자 · # 정규화)로 찾고, 팀 칸은 내 팀(나 빼고) vs 다른 팀", () => {
    expect(row.me).toEqual({ name: "팸", rarity: "epic", portraitUrl: "portrait/16000016", power: "P10", powerLabel: "파워 10", star: false });
    expect(row.lineup).toEqual({
      type: "versus",
      mates: [
        { name: "게일", imageUrl: "pin/16000035" },
        { name: "샌디", imageUrl: "pin/16000040" },
      ],
      opponents: [
        { name: "프랭크", imageUrl: "pin/16000020" },
        { name: "바이런", imageUrl: "pin/16000042" },
        { name: "엠즈", imageUrl: "pin/16000030" },
      ],
    });
  });

  it("듀얼(한 사람이 같은 태그로 셋)은 내 첫 브롤러가 내 브롤러 칸, 나머지 둘이 우리 팀 칸이고, 트로피 변동은 셋의 합이다", () => {
    const duel = battle({
      mode: "DUELS",
      result: "victory",
      starPlayerTag: null,
      trophyChange: null,
      teams: [
        [p("#CCC", "Kairos", [16000020, "프랭크"]), p("#CCC", "Kairos", [16000042, "바이런"]), p("#CCC", "Kairos", [16000030, "엠즈"])],
        [
          p("#2LYV0CGPJ", "방랑하는고래", [16000016, "팸"], { trophyChange: 8 }),
          p("#2LYV0CGPJ", "방랑하는고래", [16000035, "게일"], { trophyChange: 8 }),
          p("#2LYV0CGPJ", "방랑하는고래", [16000040, "샌디"], { trophyChange: 6 }),
        ],
      ],
    });
    const duelRow = toBattleRow(duel, ME);
    expect(duelRow.me?.name).toBe("팸");
    if (duelRow.lineup?.type !== "versus") throw new Error("versus");
    expect(duelRow.lineup.mates.map((m) => m.name)).toEqual(["게일", "샌디"]);
    expect(duelRow.lineup.opponents.map((o) => o.name)).toEqual(["프랭크", "바이런", "엠즈"]);
    expect(duelRow.trophyChange).toBe(22);
  });

  it("내가 스타플레이어인 전투만 내 브롤러에 표시한다(태그는 대소문자 · # 정규화, 없으면 표시 없음)", () => {
    expect(toBattleRow(battle({ starPlayerTag: "2lyv0cgpj" }), ME).me?.star).toBe(true);
    expect(toBattleRow(battle({ starPlayerTag: null }), ME).me?.star).toBe(false);
  });

  it("펼친 패널: 우리 팀(결과) · 상대 팀(반대 결과), 내 줄 · 스타 · 트로피(없으면 null), 플레이어 주소", () => {
    expect(row.panel?.type).toBe("versus");
    if (row.panel?.type !== "versus") return;
    const [ours, theirs] = row.panel.teams;
    expect(ours).toMatchObject({ label: "우리 팀", result: "defeat" });
    expect(theirs).toMatchObject({ label: "상대 팀", result: "victory" });
    expect(row.panel.ranked).toBe(false);
    expect(ours.players.map((x) => [x.name, x.me])).toEqual([
      ["다람쥐", false],
      ["방랑하는고래", true],
      ["모래성", false],
    ]);
    expect(ours.players[1]).toMatchObject({ href: "/players/%232LYV0CGPJ", brawlerName: "팸", pinUrl: "pin/16000016", power: "P10", trophies: "812" });
    expect(theirs.players[0]).toMatchObject({ name: "Kairos", star: true, trophies: "840" });
    expect(theirs.players[2].trophies).toBeNull();
  });

  it("무승부는 두 팀 모두 무승부, 결과가 없으면 결과 null", () => {
    const draw = toBattleRow(battle({ result: "draw" }), ME);
    expect(draw.result).toEqual({ type: "draw" });
    if (draw.panel?.type === "versus") expect(draw.panel.teams.map((t) => t.result)).toEqual(["draw", "draw"]);
    const unknown = toBattleRow(battle({ result: null }), ME);
    expect(unknown.result).toBeNull();
    if (unknown.panel?.type === "versus") expect(unknown.panel.teams.map((t) => t.result)).toEqual([null, null]);
  });

  it("경쟁전(SOLO_RANKED)은 유형 표시 '경쟁전' 과 트로피 대신 랭크 그림", () => {
    const ranked = toBattleRow(
      battle({
        type: "SOLO_RANKED",
        trophyChange: null,
        teams: [[{ ...ME_P, rankedRank: "MASTERS_2" }], [{ ...OPP1, rankedRank: null }]],
      }),
      ME,
    );
    expect(ranked.typeTag).toBe("경쟁전");
    expect(ranked.trophyChange).toBeNull();
    if (ranked.panel?.type !== "versus") throw new Error("versus");
    expect(ranked.panel.ranked).toBe(true);
    expect(ranked.panel.teams[0].players[0].rank).toEqual({ name: "마스터 II", iconUrl: "/assets/ranked/masters_2.png" });
    expect(ranked.panel.teams[1].players[0].rank).toBeNull();
  });

  it.each<[Battle["type"], string | null]>([
    ["FRIENDLY", "친선"],
    ["CHALLENGE", "챌린지"],
    ["TOURNAMENT", "토너먼트"],
    ["CHAMPIONSHIP_CHALLENGE", "챔피언십"],
    ["RANKED", null],
    [null, null],
  ])("유형 %s → %s", (type, tag) => {
    expect(toBattleRow(battle({ type }), ME).typeTag).toBe(tag);
  });

  it("이벤트가 없으면 전투 모드 이름 · 색 키 없음 · 맵 이름 없음", () => {
    const r = toBattleRow(battle({ event: null, mode: "BRAWL_BALL" }), ME);
    expect(r.mode).toEqual({ name: "브롤볼", key: null, iconUrl: null });
    expect(r.mapName).toBeNull();
  });
});

describe("toBattleRow — 전투 수치", () => {
  const me = (stats?: [number, number, number]) => p("#2lyv0cgpj", "방랑하는고래", [16000016, "팸"], { stats });
  const other = (tag: string, stats?: [number, number, number]) => p(tag, tag, [16000020, "프랭크"], { stats });
  const versusPanel = (teams: BattlePlayer[][], over: Partial<Battle> = {}) => {
    const panel = toBattleRow(battle({ teams, ...over }), ME).panel;
    if (panel?.type !== "versus") throw new Error("versus");
    return panel;
  };
  const ratios = (teams: BattlePlayer[][]) => versusPanel(teams).teams.map((t) => t.players.map((x) => x.stats?.damageRatio));

  it("내 수치는 내 태그로 찾은 팀원의 값이고, 낭독 글은 원래 값이다", () => {
    expect(toBattleRow(battle({ teams: [[other("#AAA", [1, 1, 100]), me([6, 2, 58340])], [other("#CCC", [9, 9, 900])]] }), ME).stats).toEqual({
      kills: 6,
      deaths: 2,
      damage: "58,340",
      damageCompact: "58.3K",
      spoken: "처치 6, 사망 2, 피해량 58,340",
    });
  });

  it("진짜 0 은 값이고, 값이 없으면 null 이다", () => {
    expect(toBattleRow(battle({ teams: [[me([0, 0, 0])], [other("#CCC")]] }), ME).stats).toMatchObject({ kills: 0, deaths: 0, damage: "0", damageCompact: "0" });
    expect(toBattleRow(battle({ teams: [[me()], [other("#CCC", [1, 1, 1])]] }), ME).stats).toBeNull();
  });

  it("등록되지 않은 브롤러로 한 전투에도 내 수치가 있다", () => {
    const unknown = { ...me([3, 1, 20000]), brawler: { brawler: null, power: 11, trophies: 10, trophyChange: null } };
    const row = toBattleRow(battle({ teams: [[unknown], [other("#CCC")]] }), ME);
    expect(row.me).toBeNull();
    expect(row.stats?.damage).toBe("20,000");
  });

  it("내 태그가 팀에 없으면 다른 팀원의 수치를 내 것으로 보이지 않는다", () => {
    expect(toBattleRow(battle({ teams: [[other("#AAA", [5, 5, 500])], [other("#CCC", [5, 5, 500])]] }), ME).stats).toBeNull();
  });

  it("결과도 순위도 없는 모드에도 값이 있으면 보인다", () => {
    const over: Partial<Battle> = { mode: "UNKNOWN", type: null, result: null };
    const teams = [[me([2, 1, 300])], [other("#CCC", [1, 2, 200])]];
    expect(toBattleRow(battle({ teams, ...over }), ME).stats?.kills).toBe(2);
    expect(versusPanel(teams, over).hasStats).toBe(true);
  });

  it("막대 비율은 두 팀을 합친 최댓값이 기준이다", () => {
    expect(ratios([[me([1, 1, 50000]), other("#AAA", [1, 1, 25000])], [other("#CCC", [1, 1, 100000])]])).toEqual([[0.5, 0.25], [1]]);
  });

  it("두 팀의 피해량이 모두 0 이면 비율이 없다", () => {
    expect(ratios([[me([1, 0, 0])], [other("#CCC", [0, 1, 0])]])).toEqual([[null], [null]]);
  });

  it("아무에게도 값이 없으면 hasStats 가 거짓이고, 일부에게만 있으면 참이며 빈 팀원은 null 이다", () => {
    expect(versusPanel([[me()], [other("#CCC")]]).hasStats).toBe(false);
    const partial = versusPanel([[me([1, 1, 10])], [other("#CCC")]]);
    expect(partial.hasStats).toBe(true);
    expect(partial.teams[1].players[0].stats).toBeNull();
  });
});

describe("toBattleRow — 밴", () => {
  it("팀마다 팀원 차례로 모으고, 겹쳐도 묶지 않으며, 밴이 없는 팀은 비어 있다", () => {
    const teams = [
      [
        p("#AAA", "가", [16000001, "콜트"], { ban: [16000011, "모티스"] }),
        p("#2lyv0cgpj", "나", [16000002, "불"], { ban: [16000012, "크로우"] }),
        p("#BBB", "다", [16000003, "브록"], { ban: [16000011, "모티스"] }),
      ],
      [p("#CCC", "라", [16000020, "프랭크"])],
    ];
    const panel = toBattleRow(battle({ type: "FRIENDLY", teams }), ME).panel;
    if (panel?.type !== "versus") throw new Error("versus");
    expect(panel.teams[0].bans).toEqual([
      { name: "모티스", imageUrl: "pin/16000011" },
      { name: "크로우", imageUrl: "pin/16000012" },
      { name: "모티스", imageUrl: "pin/16000011" },
    ]);
    expect(panel.teams[1].bans).toEqual([]);
  });
});

describe("toBattleRow — 순위형(쇼다운)", () => {
  const solo = battle({
    mode: "SOLO_SHOWDOWN",
    event: { id: 15000959, modeId: 6, modeColorKey: "showdown", modeName: "솔로 쇼다운", modeIconUrl: "mode/6", mapName: "플라잉 판타지" },
    result: null,
    rank: 2,
    trophyChange: 7,
    starPlayerTag: null,
    teams: [[OPP1], [ME_P], [MATE1], [OPP2], [MATE2], [OPP3], [p("#F1", "f1", [1, "a"])], [p("#F2", "f2", [2, "b"])], [p("#F3", "f3", [3, "c"])], [p("#F4", "f4", [4, "d"])]],
    resultType: "RANK",
  });

  it("결과는 순위, 팀 칸은 '솔로 · 10명', 패널은 순위 카드(팀 차례가 순위)", () => {
    const r = toBattleRow(solo, ME);
    expect(r.result).toEqual({ type: "rank", rank: 2 });
    expect(r.mode.key).toBe("showdown");
    expect(r.lineup).toEqual({ type: "count", label: "솔로 · 10명" });
    if (r.panel?.type !== "rank") throw new Error("rank");
    expect(r.panel.cards.map((c) => [c.rank, c.me, c.players.map((x) => x.name)])).toEqual([
      [1, false, ["Kairos"]],
      [2, true, ["방랑하는고래"]],
      [3, false, ["다람쥐"]],
      [4, false, ["루미"]],
      [5, false, ["모래성"]],
      [6, false, ["초코칩"]],
      [7, false, ["f1"]],
      [8, false, ["f2"]],
      [9, false, ["f3"]],
      [10, false, ["f4"]],
    ]);
  });

  it("듀오(팀당 둘)는 '듀오 · 5팀', 카드마다 두 줄", () => {
    const duo = toBattleRow(
      battle({ mode: "DUO_SHOWDOWN", result: null, rank: 1, teams: [[ME_P, MATE1], [OPP1, OPP2], [OPP3, MATE2], [p("#F1", "f1", [1, "a"]), p("#F2", "f2", [2, "b"])], [p("#F3", "f3", [3, "c"]), p("#F4", "f4", [4, "d"])]], resultType: "RANK" }),
      ME,
    );
    expect(duo.lineup).toEqual({ type: "count", label: "듀오 · 5팀" });
    if (duo.panel?.type !== "rank") throw new Error("rank");
    expect(duo.panel.cards[0]).toMatchObject({ rank: 1, me: true });
    expect(duo.panel.cards[0].players.map((x) => x.name)).toEqual(["방랑하는고래", "다람쥐"]);
  });
});

describe("toBattleRow — 팀이 없는 전투", () => {
  it("내 브롤러 · 팀 칸 · 패널이 없다", () => {
    const r = toBattleRow(battle({ teams: [] }), ME);
    expect(r.me).toBeNull();
    expect(r.lineup).toBeNull();
    expect(r.panel).toBeNull();
  });
});
