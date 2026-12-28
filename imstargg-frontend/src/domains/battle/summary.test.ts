import { describe, expect, it } from "vitest";
import type { Battle, BattlePlayer } from "@/domains/battle/model";
import {
  countedBattleResult,
  findPlayerInBattle,
  playerTrophyChange,
  resultCountText,
  summarizeBattles,
  summarizeModes,
  summarizeRecentBattles,
} from "@/domains/battle/summary";
import type { BrawlerRole } from "@/domains/brawler/dto";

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

const ME = "#ME";

/** 내가 그 브롤러로 한 전투. id 가 null 이면 등록되지 않은 브롤러다. */
function withBrawler(b: Battle, id: number | null, role: BrawlerRole = "TANK"): Battle {
  const me = player(ME);
  const brawler = id === null ? null : { id, name: `브롤러${id}`, rarity: "RARE" as const, role, portraitImageUrl: null, pinImageUrl: null };
  return { ...b, teams: [[{ ...me, brawler: { ...me.brawler, brawler } }], ...b.teams.slice(1)] };
}

function withMode(b: Battle, modeId: number): Battle {
  return { ...b, event: { id: 1, modeId, modeColorKey: "heist", modeName: `모드${modeId}`, modeIconUrl: `m/${modeId}`, mapName: "맵" } };
}

const times = (count: number, b: Battle): Battle[] => Array.from({ length: count }, () => b);

describe("summarizeRecentBattles", () => {
  it("센 전투로 승패 · 승률 · 많이 쓴 브롤러 셋 · 역할 일곱의 전투 수를 만든다(무승부는 승률에서 뺀다)", () => {
    const s = summarizeRecentBattles(
      [
        withBrawler(resultBattle("victory"), 1, "DAMAGE_DEALER"),
        withBrawler(resultBattle("victory"), 1, "DAMAGE_DEALER"),
        withBrawler(resultBattle("defeat"), 1, "DAMAGE_DEALER"),
        withBrawler(resultBattle("victory"), 2, "SUPPORT"),
        withBrawler(resultBattle("defeat"), 2, "SUPPORT"),
        withBrawler(resultBattle("draw"), 3),
        withBrawler(resultBattle("victory"), 4),
        withBrawler(resultBattle(null), 5, "CONTROLLER"), // 결과가 없는 전투는 세지 않는다
      ],
      ME,
    );
    expect(s).toMatchObject({ counted: 7, victories: 4, draws: 1, defeats: 2, winRate: 4 / 6 });
    expect(s?.topBrawlers.map((t) => [t.brawler.id, t.counted, t.victories, t.draws, t.defeats, t.winRate])).toEqual([
      [1, 3, 2, 0, 1, 2 / 3],
      [2, 2, 1, 0, 1, 0.5],
      [3, 1, 0, 1, 0, null],
    ]);
    expect(s?.roles).toEqual([
      { role: "TANK", counted: 2 },
      { role: "DAMAGE_DEALER", counted: 3 },
      { role: "ASSASSIN", counted: 0 },
      { role: "MARKSMAN", counted: 0 },
      { role: "ARTILLERY", counted: 0 },
      { role: "CONTROLLER", counted: 0 },
      { role: "SUPPORT", counted: 2 },
    ]);
  });

  it("앞의 25판을 자른 뒤에 센다", () => {
    const list = [...times(5, resultBattle(null)), ...times(25, resultBattle("victory"))];
    expect(summarizeRecentBattles(list, ME)?.counted).toBe(20);
  });

  it("브롤러를 모르는 전투는 승패에는 들고 브롤러 · 역할에는 들지 않는다", () => {
    const s = summarizeRecentBattles([withBrawler(resultBattle("victory"), null)], ME);
    expect(s).toMatchObject({ counted: 1, victories: 1, topBrawlers: [] });
    expect(s?.roles.map((r) => r.counted)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("전투 수가 같으면 먼저 나온 쪽이 앞이다", () => {
    const list = [9, 2, 7, 2, 9, 7].map((id) => withBrawler(resultBattle("victory"), id));
    expect(summarizeRecentBattles(list, ME)?.topBrawlers.map((t) => t.brawler.id)).toEqual([9, 2, 7]);
  });

  it("트로피 변동은 센 전투의 합이고, 듀얼은 브롤러마다의 합이 들며, 25판 뒤는 세지 않고, 걸린 판이 없으면 null", () => {
    const trophyBattle = (result: Battle["result"], trophyChange: number | null): Battle => ({ ...resultBattle(result), trophyChange });
    const duel: Battle = { ...resultBattle("victory"), mode: "DUELS", teams: [[player(ME, 8), player(ME, 8), player(ME, 6)], [player("#B", -4)]] };
    const trophyChange = (battles: Battle[]) => summarizeRecentBattles(battles, ME)?.trophyChange;
    expect(trophyChange([trophyBattle("victory", 8), trophyBattle("defeat", -6), trophyBattle("victory", null), trophyBattle(null, 100)])).toBe(2);
    expect(trophyChange([duel, trophyBattle("defeat", -6)])).toBe(16);
    expect(trophyChange([...times(25, trophyBattle("defeat", -1)), trophyBattle("victory", 100)])).toBe(-25);
    expect(trophyChange([trophyBattle("victory", null)])).toBeNull();
  });

  it("트로피가 걸린 판의 합이 0 이면 null 이 아니라 0 이다", () => {
    const list: Battle[] = [
      { ...resultBattle("victory"), trophyChange: 8 },
      { ...resultBattle("defeat"), trophyChange: -8 },
    ];
    expect(summarizeRecentBattles(list, ME)?.trophyChange).toBe(0);
  });

  it("센 전투가 없으면 null", () => {
    expect(summarizeRecentBattles([], ME)).toBeNull();
    expect(summarizeRecentBattles([resultBattle(null)], ME)).toBeNull();
  });
});

describe("summarizeModes", () => {
  it("이벤트 모드 번호로 묶어 많은 차례 다섯과 그 밖의 묶음을 만든다", () => {
    const s = summarizeModes([
      ...[5, 2, 2, 17, 20, 45, 46].map((modeId) => withMode(resultBattle("victory"), modeId)),
      withMode(resultBattle("defeat"), 2),
      withMode(resultBattle(null), 3), // 세지 않는다
    ]);
    expect(s?.modes[0]).toEqual({ key: "2", name: "모드2", colorKey: "heist", iconUrl: "m/2", counted: 3, victories: 2, draws: 0, defeats: 1, winRate: 2 / 3 });
    expect(s?.modes.map((m) => m.key)).toEqual(["2", "5", "17", "20", "45"]);
    expect(s?.rest).toEqual({ modes: 1, counted: 1 });
  });

  it("다섯 밖의 전투 수는 모드 수가 아니라 그 모드들의 전투를 더한 값이다", () => {
    const list = [2, 5, 17, 20, 45, 46].flatMap((modeId) => times(2, withMode(resultBattle("victory"), modeId)));
    expect(summarizeModes(list)?.rest).toEqual({ modes: 1, counted: 2 });
  });

  it("전투 수가 같으면 먼저 나온 쪽이 앞이다", () => {
    const list = [9, 2, 0, 2, 9, 0].map((modeId) => withMode(resultBattle("victory"), modeId));
    expect(summarizeModes(list)?.modes.map((m) => m.key)).toEqual(["9", "2", "0"]);
  });

  it("이벤트나 모드 번호가 없으면 전투 모드로 묶고 그 이름을 쓴다", () => {
    const noMode: Battle = {
      ...resultBattle("draw"),
      event: { id: 1, modeId: null, modeColorKey: null, modeName: null, modeIconUrl: null, mapName: "맵" },
    };
    expect(summarizeModes([resultBattle("victory"), noMode])).toEqual({
      modes: [{ key: "GEM_GRAB", name: "젬그랩", colorKey: null, iconUrl: null, counted: 2, victories: 1, draws: 1, defeats: 0, winRate: 1 }],
      rest: null,
    });
  });

  it("앞의 25판을 자른 뒤에 센다", () => {
    const list = [...times(5, resultBattle(null)), ...times(25, resultBattle("victory"))];
    expect(summarizeModes(list)?.modes.map((m) => m.counted)).toEqual([20]);
  });

  it("센 전투가 없으면 null", () => {
    expect(summarizeModes([])).toBeNull();
    expect(summarizeModes([resultBattle(null)])).toBeNull();
  });
});

describe("resultCountText", () => {
  it("무승부는 있을 때만 적는다", () => {
    expect(resultCountText({ victories: 15, draws: 0, defeats: 10 })).toBe("15승 10패");
    expect(resultCountText({ victories: 7, draws: 4, defeats: 10 })).toBe("7승 4무 10패");
    expect(resultCountText({ victories: 0, draws: 1, defeats: 0 })).toBe("0승 1무 0패");
  });
});
