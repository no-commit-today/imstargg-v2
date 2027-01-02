import { describe, expect, it } from "vitest";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import { teamCountLabel, toPlayerBattle, type TeamPlayer } from "@/domains/battle/teams";
import type { Brawler } from "@/domains/brawler/model";

const ME = "#ME";

const brawler = (id: number): Brawler => ({ id, name: `브롤러${id}`, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null });

interface PlayerOptions {
  brawlerId?: number;
  /** 처치 · 사망 · 피해량 */
  stats?: [number, number, number];
  bannedBrawlerId?: number;
}

function player(tag: string, { brawlerId = 1, stats, bannedBrawlerId }: PlayerOptions = {}): BattlePlayer {
  return {
    tag,
    name: tag,
    rankedRank: null,
    brawler: { brawler: brawler(brawlerId), power: 11, trophies: null, trophyChange: null },
    stats: stats ? { kills: stats[0], deaths: stats[1], damageDealt: stats[2] } : null,
    bannedBrawler: bannedBrawlerId === undefined ? null : brawler(bannedBrawlerId),
  };
}

function battle(teams: BattlePlayer[][], over: Partial<Battle> = {}): Battle {
  return {
    battleTime: "2026-12-08T00:00:00Z",
    event: null,
    mode: "GEM_GRAB",
    type: "RANKED",
    result: "defeat",
    duration: null,
    starPlayerTag: null,
    rank: null,
    trophyChange: null,
    teams,
    resultType: over.rank != null ? "RANK" : "RESULT",
    ...over,
  };
}

const tags = (players: readonly TeamPlayer[]) => players.map((p) => p.player.tag);

function versusTeams(b: Battle) {
  const { teams } = toPlayerBattle(b, ME);
  if (teams?.type !== "versus") throw new Error("versus");
  return teams;
}

describe("toPlayerBattle — 결과형", () => {
  it("나는 태그(대소문자 · # 정규화)로 찾고, 내 팀 · 상대 팀은 응답의 팀원 차례 그대로다", () => {
    const b = battle([
      [player("#C"), player("#D")],
      [player("#A"), player("me"), player("#B")],
    ]);
    const { me, mates } = toPlayerBattle(b, ME);
    expect(me?.player.tag).toBe("me");
    expect(tags(mates)).toEqual(["#A", "#B"]);
    const { myTeam, enemyTeam } = versusTeams(b);
    expect(tags(myTeam.players)).toEqual(["#A", "me", "#B"]);
    expect(myTeam.players.map((p) => p.me)).toEqual([false, true, false]);
    expect(tags(enemyTeam.players)).toEqual(["#C", "#D"]);
  });

  it("듀얼(한 사람이 같은 태그로 셋)은 첫 브롤러가 나이고, 나머지 둘은 팀원으로 남는다", () => {
    const b = battle([
      [player("#C"), player("#C"), player("#C")],
      [player(ME, { brawlerId: 1 }), player(ME, { brawlerId: 2 }), player(ME, { brawlerId: 3 })],
    ]);
    const { me, mates } = toPlayerBattle(b, ME);
    expect(me?.player.brawler.brawler?.id).toBe(1);
    expect(mates.map((p) => p.player.brawler.brawler?.id)).toEqual([2, 3]);
    expect(versusTeams(b).myTeam.players.map((p) => p.me)).toEqual([true, true, true]);
  });

  it("스타플레이어는 태그(대소문자 · # 정규화)로 표시하고, 없으면 아무도 아니다", () => {
    const teams = [[player(ME)], [player("#C")]];
    const stars = (starPlayerTag: string | null) => {
      const { myTeam, enemyTeam } = versusTeams(battle(teams, { starPlayerTag }));
      return [myTeam.players[0].star, enemyTeam.players[0].star];
    };
    expect(stars("me")).toEqual([true, false]);
    expect(stars("#C")).toEqual([false, true]);
    expect(stars(null)).toEqual([false, false]);
  });

  it.each([
    ["victory", "defeat"],
    ["defeat", "victory"],
    ["draw", "draw"],
    [null, null],
  ] as const)("내 팀 결과가 %s 면 상대 팀은 %s", (mine, enemy) => {
    const b = battle([[player(ME)], [player("#C")]], { result: mine });
    expect(toPlayerBattle(b, ME).result).toEqual(mine === null ? null : { type: mine });
    const { myTeam, enemyTeam } = versusTeams(b);
    expect([myTeam.result, enemyTeam.result]).toEqual([mine, enemy]);
  });

  it("내 태그가 팀에 없으면 나는 null 이고 첫 팀을 내 팀으로 본다", () => {
    const b = battle([[player("#A")], [player("#C")]]);
    const { me, mates } = toPlayerBattle(b, ME);
    expect(me).toBeNull();
    expect(tags(mates)).toEqual(["#A"]);
    const { myTeam, enemyTeam } = versusTeams(b);
    expect(tags(myTeam.players)).toEqual(["#A"]);
    expect(tags(enemyTeam.players)).toEqual(["#C"]);
  });

  it("빈 팀은 없는 것으로 본다", () => {
    const { myTeam, enemyTeam } = versusTeams(battle([[], [player("#C")], [player(ME)]]));
    expect(tags(myTeam.players)).toEqual([ME]);
    expect(tags(enemyTeam.players)).toEqual(["#C"]);
    expect(toPlayerBattle(battle([[], []]), ME)).toEqual({ result: { type: "defeat" }, me: null, mates: [], teams: null });
  });
});

describe("toPlayerBattle — 전투 수치 · 밴", () => {
  const damageRatios = (teams: BattlePlayer[][]) => {
    const { myTeam, enemyTeam } = versusTeams(battle(teams));
    return [myTeam, enemyTeam].map((team) => team.players.map((p) => p.damageRatio));
  };

  it("막대 비율은 두 팀을 합친 최댓값이 기준이고, 모두 0 이면 비율이 없다", () => {
    expect(
      damageRatios([[player(ME, { stats: [1, 1, 50000] }), player("#A", { stats: [1, 1, 25000] })], [player("#C", { stats: [1, 1, 100000] })]]),
    ).toEqual([[0.5, 0.25], [1]]);
    expect(damageRatios([[player(ME, { stats: [1, 0, 0] })], [player("#C", { stats: [0, 1, 0] })]])).toEqual([[null], [null]]);
  });

  it("전투 수치가 없는 팀원은 비율이 없다", () => {
    expect(damageRatios([[player(ME, { stats: [1, 1, 10] })], [player("#C")]])).toEqual([[1], [null]]);
  });

  it("아무에게도 값이 없으면 hasStats 가 거짓이고, 일부에게만 있으면 참이다(0 은 값이다)", () => {
    expect(versusTeams(battle([[player(ME)], [player("#C")]])).hasStats).toBe(false);
    expect(versusTeams(battle([[player(ME)], [player("#C", { stats: [0, 0, 0] })]])).hasStats).toBe(true);
  });

  it("밴은 팀마다 팀원 차례로 모으고 겹쳐도 묶지 않는다", () => {
    const { myTeam, enemyTeam } = versusTeams(
      battle([[player("#A", { bannedBrawlerId: 11 }), player(ME, { bannedBrawlerId: 12 }), player("#B", { bannedBrawlerId: 11 })], [player("#C")]]),
    );
    expect(myTeam.bannedBrawlers.map((b) => b.id)).toEqual([11, 12, 11]);
    expect(enemyTeam.bannedBrawlers).toEqual([]);
    // 앞뒤가 다른 값이라 거꾸로 모으면 어긋난다.
    const inOrder = versusTeams(
      battle([[player("#A", { bannedBrawlerId: 11 }), player(ME, { bannedBrawlerId: 12 }), player("#B", { bannedBrawlerId: 13 })], [player("#C")]]),
    );
    expect(inOrder.myTeam.bannedBrawlers.map((b) => b.id)).toEqual([11, 12, 13]);
  });
});

describe("toPlayerBattle — 순위형(쇼다운)", () => {
  const duo = [[player("#A"), player("#B")], [player(ME), player("#C")], [player("#D")]];

  it("순위가 있으면 결과가 함께 와도 순위가 먼저다", () => {
    expect(toPlayerBattle(battle(duo, { result: "victory", rank: 2 }), ME).result).toEqual({ type: "rank", rank: 2 });
    expect(toPlayerBattle(battle([], { result: "victory", rank: 2 }), ME)).toEqual({ result: { type: "rank", rank: 2 }, me: null, mates: [], teams: null });
  });

  it("팀 차례가 순위이고 내 팀에 표시하며, 팀원은 내 팀에서 나를 뺀 나머지다", () => {
    const { me, mates, teams } = toPlayerBattle(battle(duo, { rank: 2 }), ME);
    expect(me?.player.tag).toBe(ME);
    expect(tags(mates)).toEqual(["#C"]);
    if (teams?.type !== "rank") throw new Error("rank");
    expect(teams.ranks.map((r) => [r.rank, r.me, tags(r.players)])).toEqual([
      [1, false, ["#A", "#B"]],
      [2, true, [ME, "#C"]],
      [3, false, ["#D"]],
    ]);
  });

  it("내 태그가 팀에 없으면 내 팀도 없다: 1위 팀을 내 팀으로 보지 않는다", () => {
    const { me, mates, teams } = toPlayerBattle(battle([[player("#A"), player("#B")], [player("#C")]], { rank: 2 }), ME);
    expect(me).toBeNull();
    expect(mates).toEqual([]);
    if (teams?.type !== "rank") throw new Error("rank");
    expect(teams.ranks.map((r) => r.me)).toEqual([false, false]);
  });
});

describe("teamCountLabel: 인원 글자", () => {
  const teams = (count: number, size: number) => Array.from({ length: count }, () => ({ players: Array.from({ length: size }) }));

  it.each([
    ["솔로 열", teams(10, 1), "솔로 · 10명"],
    ["듀오 다섯", teams(5, 2), "듀오 · 5팀"],
    ["한 팀이 한 명 모자란 듀오 다섯", [...teams(1, 1), ...teams(4, 2)], "듀오 · 5팀"],
    ["트리오 넷", teams(4, 3), "트리오 · 4팀"],
    ["다섯 명 두 팀", teams(2, 5), "5인 · 2팀"],
  ])("%s", (_, value, label) => {
    expect(teamCountLabel(value)).toBe(label);
  });
});
