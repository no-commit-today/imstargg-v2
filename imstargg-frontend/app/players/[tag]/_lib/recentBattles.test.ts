import { describe, expect, it } from "vitest";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import { toModeWinRates, toRecentSummary } from "./recentBattles";
import type { EventModeKey } from "@/domains/event/modeKey";

const ME = "#2LYV0CGPJ";

function player(tag: string, brawlerId: number, name: string, role: BrawlerRole = "TANK"): BattlePlayer {
  return {
    tag,
    name: tag,
    rankedRank: null,
    brawler: {
      brawler: { id: brawlerId, name, rarity: "RARE", role, portraitImageUrl: `p/${brawlerId}`, pinImageUrl: null },
      power: 11,
      trophies: 900,
      trophyChange: null,
    },
    stats: null,
    bannedBrawler: null,
  };
}

const COLOR: Partial<Record<number, EventModeKey>> = { 0: "gem-grab", 2: "heist", 6: "showdown" };

type B = { result?: Battle["result"]; rank?: number | null; me?: [number, string, BrawlerRole]; modeId?: number | null; mode?: Battle["mode"]; teams?: number; trophyChange?: number | null };

function battle({ result = null, rank = null, me = [16000001, "콜트", "DAMAGE_DEALER"], modeId = 2, mode = "HEIST", teams = 2, trophyChange = null }: B): Battle {
  const mine = player(ME, me[0], me[1], me[2]);
  return {
    battleTime: "2026-12-07T23:00:00.000Z",
    event:
      modeId === null
        ? null
        : { id: 1, modeId, modeColorKey: COLOR[modeId] ?? null, modeName: modeId === 2 ? "하이스트" : `모드${modeId}`, modeIconUrl: `m/${modeId}`, mapName: "맵" },
    mode,
    type: "RANKED",
    result,
    duration: 100,
    starPlayerTag: null,
    rank,
    trophyChange,
    teams: rank !== null ? Array.from({ length: teams }, (_, i) => (i === rank - 1 ? [mine] : [player(`#X${i}`, 1, "x")])) : [[mine], [player("#OPP", 1, "x")]],
    resultType: rank !== null ? "RANK" : "RESULT",
  };
}

describe("toRecentSummary", () => {
  it("센 전투(결과 · 순위가 있는 것)로 승패 · 승률 · 많이 쓴 브롤러 셋 · 역할 일곱 칸을 만든다", () => {
    const list = [
      battle({ result: "victory" }),
      battle({ result: "victory" }),
      battle({ result: "defeat" }),
      battle({ result: "victory", me: [16000016, "팸", "SUPPORT"] }),
      battle({ result: "defeat", me: [16000016, "팸", "SUPPORT"] }),
      battle({ result: "draw", me: [16000000, "쉘리", "DAMAGE_DEALER"] }),
      battle({ result: "victory", me: [16000020, "프랭크", "TANK"] }),
      battle({ result: null, me: [16000030, "엠즈", "CONTROLLER"] }), // 결과가 없는 전투는 세지 않는다
      battle({ rank: 2, teams: 10, me: [16000003, "브록", "MARKSMAN"], modeId: 6, mode: "SOLO_SHOWDOWN" }), // 솔로 10팀 → 4위까지 승
    ];
    const v = toRecentSummary(list, ME)!;
    expect(v).toMatchObject({ counted: 8, record: "5승 1무 2패" });
    expect(v.winRate).toBeCloseTo(5 / 7);
    expect(v.tops.map((t) => [t.name, t.battles, t.winRate, t.record])).toEqual([
      ["콜트", 3, "67%", "2승 1패"],
      ["팸", 2, "50%", "1승 1패"],
      ["쉘리", 1, "–", "0승 1무 0패"],
    ]);
    expect(v.tops[0]).toMatchObject({ id: 16000001, href: "/brawlers/16000001", portraitUrl: "p/16000001", rarity: "rare" });
    expect(v.roles.map((r) => [r.name, r.count, r.percent])).toEqual([
      ["탱커", 1, 25],
      ["대미지 딜러", 4, 100],
      ["어쌔신", 0, 0],
      ["저격수", 1, 25],
      ["투척수", 0, 0],
      ["컨트롤러", 0, 0],
      ["서포터", 2, 50],
    ]);
    expect(v.roles[1].iconUrl).toBe("/assets/icon_class_damage.svg");
  });

  it("무승부가 없으면 승패만 적는다", () => {
    expect(toRecentSummary([battle({ result: "victory" }), battle({ result: "defeat" })], ME)!.record).toBe("1승 1패");
  });

  it("트로피 변동은 센 전투(25판까지)의 합이고, 트로피가 걸린 판이 없으면 null", () => {
    const list = [
      battle({ result: "victory", trophyChange: 8 }),
      battle({ result: "defeat", trophyChange: -6 }),
      battle({ result: "victory", trophyChange: null }), // 경쟁전처럼 트로피가 걸리지 않은 판
      battle({ result: null, trophyChange: 100 }), // 결과가 없는 전투는 세지 않는다
    ];
    expect(toRecentSummary(list, ME)!.trophyChange).toBe(2);
    expect(toRecentSummary([battle({ result: "victory" })], ME)!.trophyChange).toBeNull();
    const long = [...Array.from({ length: 25 }, () => battle({ result: "defeat", trophyChange: -1 })), battle({ result: "victory", trophyChange: 100 })];
    expect(toRecentSummary(long, ME)!.trophyChange).toBe(-25);
  });

  it("브롤러마다 변동이 있는 듀얼도 트로피 변동 합에 든다", () => {
    const duel = battle({ result: "victory", mode: "DUELS" });
    const mine = [8, 8, 6].map((trophyChange, i) => {
      const p = player(ME, 16000001 + i, `브롤러${i}`);
      return { ...p, brawler: { ...p.brawler, trophyChange } };
    });
    expect(toRecentSummary([{ ...duel, teams: [mine, duel.teams[1]] }, battle({ result: "defeat", trophyChange: -6 })], ME)!.trophyChange).toBe(16);
  });

  it("센 전투가 없으면 null(카드를 두지 않는다)", () => {
    expect(toRecentSummary([], ME)).toBeNull();
    expect(toRecentSummary([battle({ result: null })], ME)).toBeNull();
  });
});

describe("toModeWinRates", () => {
  it("모드(이벤트 모드 번호, 없으면 전투 모드)마다 전투 수 · 승률, 많은 차례 다섯 줄과 그 외 묶음", () => {
    const list = [
      battle({ result: "victory", modeId: 2 }),
      battle({ result: "defeat", modeId: 2 }),
      battle({ result: "victory", modeId: 2 }),
      battle({ result: "victory", modeId: 5 }),
      battle({ result: "victory", modeId: 5 }),
      battle({ result: "draw", modeId: 17 }),
      battle({ result: "victory", modeId: 20 }),
      battle({ result: "victory", modeId: 0 }),
      battle({ result: "defeat", modeId: 45 }),
      battle({ result: "victory", modeId: null, mode: "BASKET_BRAWL" }),
      battle({ result: null, modeId: 3 }), // 세지 않는다
    ];
    const v = toModeWinRates(list)!;
    expect(v.rows.map((r) => [r.name, r.battles, r.winRate])).toEqual([
      ["하이스트", 3, "67%"],
      ["모드5", 2, "100%"],
      ["모드17", 1, "–"],
      ["모드20", 1, "100%"],
      ["모드0", 1, "100%"],
    ]);
    expect(v.rows[0]).toMatchObject({ modeKey: "heist", iconUrl: "m/2" });
    expect(v.rows[4].modeKey).toBe("gem-grab");
    expect(v.rest).toEqual({ modes: 2, battles: 2 });
  });

  it("이벤트가 없는 전투는 전투 모드 이름으로 묶고 색 키가 없다", () => {
    const v = toModeWinRates([battle({ result: "victory", modeId: null, mode: "BRAWL_BALL" })])!;
    expect(v.rows).toEqual([{ key: "BRAWL_BALL", name: "브롤볼", modeKey: null, iconUrl: null, battles: 1, winRate: "100%" }]);
    expect(v.rest).toBeNull();
  });

  it("센 전투가 없으면 null", () => {
    expect(toModeWinRates([])).toBeNull();
  });
});
