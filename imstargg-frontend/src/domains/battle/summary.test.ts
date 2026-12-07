import { describe, expect, it } from "vitest";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import {
  battleOutcome,
  findPlayerInBattle,
  summarizeBattles,
} from "@/domains/battle/summary";

function player(tag: string): BattlePlayer {
  return {
    tag,
    name: tag,
    rankedRank: null,
    brawler: { brawler: null, power: 11, trophies: null, trophyChange: null },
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

describe("battleOutcome", () => {
  it("솔로 10팀 4위는 승, 5위는 패", () => {
    expect(battleOutcome(rankBattle(4, 10))).toBe("win");
    expect(battleOutcome(rankBattle(5, 10))).toBe("loss");
  });

  it("듀오 5팀 2위는 승, 3위는 패", () => {
    expect(battleOutcome(rankBattle(2, 5))).toBe("win");
    expect(battleOutcome(rankBattle(3, 5))).toBe("loss");
  });

  it("result · rank 둘 다 없으면 null", () => {
    expect(battleOutcome(resultBattle(null))).toBeNull();
  });
});

describe("summarizeBattles", () => {
  it("결과형: VICTORY 승 · DEFEAT 패 · DRAW 는 판 수에만 센다", () => {
    const s = summarizeBattles([
      resultBattle("VICTORY"),
      resultBattle("DEFEAT"),
      resultBattle("DRAW"),
    ]);
    expect(s).toEqual({ counted: 3, wins: 1, losses: 1, winRate: 0.5 });
  });

  it("솔로 10팀 4위 승 · 5위 패, 듀오 5팀 2위 승 · 3위 패", () => {
    const s = summarizeBattles([
      rankBattle(4, 10),
      rankBattle(5, 10),
      rankBattle(2, 5),
      rankBattle(3, 5),
    ]);
    expect(s).toEqual({ counted: 4, wins: 2, losses: 2, winRate: 0.5 });
  });

  it("result · rank 둘 다 없으면 세지 않는다", () => {
    const s = summarizeBattles([resultBattle(null), resultBattle("VICTORY")]);
    expect(s).toEqual({ counted: 1, wins: 1, losses: 0, winRate: 1 });
  });

  it("25개만 본다", () => {
    const battles = Array.from({ length: 30 }, () => resultBattle("VICTORY"));
    const s = summarizeBattles(battles);
    expect(s.counted).toBeLessThanOrEqual(25);
    expect(s.counted).toBe(25);
  });

  it("limit 을 바꿀 수 있다", () => {
    const battles = Array.from({ length: 30 }, () => resultBattle("DEFEAT"));
    expect(summarizeBattles(battles, 10).counted).toBe(10);
  });

  it("승+패 0 이면 winRate null", () => {
    expect(summarizeBattles([resultBattle("DRAW")])).toEqual({
      counted: 1,
      wins: 0,
      losses: 0,
      winRate: null,
    });
    expect(summarizeBattles([])).toEqual({ counted: 0, wins: 0, losses: 0, winRate: null });
  });
});

describe("findPlayerInBattle", () => {
  it("대소문자 · # 를 무시한다", () => {
    const b = resultBattle("VICTORY");
    expect(findPlayerInBattle(b, "a")?.tag).toBe("#A");
    expect(findPlayerInBattle(b, "#b")?.tag).toBe("#B");
  });

  it("없으면 null", () => {
    expect(findPlayerInBattle(resultBattle("VICTORY"), "#ZZZ")).toBeNull();
  });
});
