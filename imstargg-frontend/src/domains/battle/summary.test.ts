import { describe, expect, it } from "vitest";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import {
  countedBattleResult,
  findPlayerInBattle,
  playerTrophyChange,
  summarizeBattles,
} from "@/domains/battle/summary";

function player(tag: string, trophyChange: number | null = null): BattlePlayer {
  return {
    tag,
    name: tag,
    rankedRank: null,
    brawler: { brawler: null, power: 11, trophies: null, trophyChange },
    stats: null,
    bannedBrawler: null,
  };
}

function resultBattle(result: Battle["result"]): Battle {
  return {
    battleTime: "2026-12-08T00:00:00Z",
    event: null,
    mode: "GEM_GRAB",
    type: null,
    result,
    duration: null,
    starPlayerTag: null,
    rank: null,
    trophyChange: null,
    teams: [[player("#A")], [player("#B")]],
    resultType: "RESULT",
  };
}

function rankBattle(rank: number | null, teamCount: number): Battle {
  return {
    ...resultBattle(null),
    mode: teamCount === 10 ? "SOLO_SHOWDOWN" : "DUO_SHOWDOWN",
    rank,
    teams: Array.from({ length: teamCount }, (_, i) => [player(`#T${i}`)]),
    resultType: rank != null ? "RANK" : "RESULT",
  };
}

describe("countedBattleResult", () => {
  it("솔로 10팀 4위는 승, 5위는 패", () => {
    expect(countedBattleResult(rankBattle(4, 10))).toBe("victory");
    expect(countedBattleResult(rankBattle(5, 10))).toBe("defeat");
  });

  it("듀오 5팀 2위는 승, 3위는 패", () => {
    expect(countedBattleResult(rankBattle(2, 5))).toBe("victory");
    expect(countedBattleResult(rankBattle(3, 5))).toBe("defeat");
  });

  it("result · rank 둘 다 없으면 null", () => {
    expect(countedBattleResult(resultBattle(null))).toBeNull();
  });
});

describe("summarizeBattles", () => {
  it("결과형: VICTORY 승 · DEFEAT 패 · DRAW 무. 승률은 승 ÷ (승 + 패)", () => {
    const s = summarizeBattles([
      resultBattle("victory"),
      resultBattle("defeat"),
      resultBattle("draw"),
    ]);
    expect(s).toEqual({ counted: 3, victories: 1, draws: 1, defeats: 1, winRate: 0.5 });
  });

  it("솔로 10팀 4위 승 · 5위 패, 듀오 5팀 2위 승 · 3위 패", () => {
    const s = summarizeBattles([
      rankBattle(4, 10),
      rankBattle(5, 10),
      rankBattle(2, 5),
      rankBattle(3, 5),
    ]);
    expect(s).toEqual({ counted: 4, victories: 2, draws: 0, defeats: 2, winRate: 0.5 });
  });

  it("result · rank 둘 다 없으면 세지 않는다", () => {
    const s = summarizeBattles([resultBattle(null), resultBattle("victory")]);
    expect(s).toEqual({ counted: 1, victories: 1, draws: 0, defeats: 0, winRate: 1 });
  });

  it("25개만 본다", () => {
    const battles = Array.from({ length: 30 }, () => resultBattle("victory"));
    const s = summarizeBattles(battles);
    expect(s.counted).toBeLessThanOrEqual(25);
    expect(s.counted).toBe(25);
  });

  it("limit 을 바꿀 수 있다", () => {
    const battles = Array.from({ length: 30 }, () => resultBattle("defeat"));
    expect(summarizeBattles(battles, 10).counted).toBe(10);
  });

  it("승+패 0 이면 winRate null", () => {
    expect(summarizeBattles([resultBattle("draw")])).toEqual({
      counted: 1,
      victories: 0,
      draws: 1,
      defeats: 0,
      winRate: null,
    });
    expect(summarizeBattles([])).toEqual({ counted: 0, victories: 0, draws: 0, defeats: 0, winRate: null });
  });
});

describe("findPlayerInBattle", () => {
  it("대소문자 · # 를 무시한다", () => {
    const b = resultBattle("victory");
    expect(findPlayerInBattle(b, "a")?.tag).toBe("#A");
    expect(findPlayerInBattle(b, "#b")?.tag).toBe("#B");
  });

  it("없으면 null", () => {
    expect(findPlayerInBattle(resultBattle("victory"), "#ZZZ")).toBeNull();
  });
});

describe("playerTrophyChange", () => {
  const duel = (mine: number[]): Battle => ({
    ...resultBattle("victory"),
    mode: "DUELS",
    teams: [[player("#B", -4), player("#B", -4), player("#B", -4)], mine.map((change) => player("#A", change))],
  });

  it("전투에 변동이 있으면 그 값이다", () => {
    expect(playerTrophyChange({ ...duel([8, 8, 6]), trophyChange: 7 }, "#A")).toBe(7);
  });

  it("듀얼은 전투에 변동이 없고 브롤러마다 있어, 그 플레이어 브롤러들의 합이다", () => {
    expect(playerTrophyChange(duel([8, 8, 6]), "a")).toBe(22);
    expect(playerTrophyChange(duel([8, 8, 6]), "#B")).toBe(-12);
  });

  it("합이 0 이면(친선 듀얼) 트로피가 걸리지 않은 전투처럼 null", () => {
    expect(playerTrophyChange(duel([0, 0, 0]), "#A")).toBeNull();
  });

  it("전투에도 브롤러에도 변동이 없으면(경쟁전) null", () => {
    expect(playerTrophyChange(resultBattle("victory"), "#A")).toBeNull();
  });
});
