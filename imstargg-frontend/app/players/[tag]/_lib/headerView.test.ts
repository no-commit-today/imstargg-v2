import { describe, expect, it } from "vitest";
import type { Battle } from "@/domains/battle/model";
import type { Player } from "@/domains/player/model";
import { toProfileView, toRankedKpi, toRecentKpis } from "./headerView";

const PLAYER: Player = {
  tag: "#2LYV0CGPJ",
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: "https://cdn.test/icon.webp",
  trophies: 57493,
  highestTrophies: 59976,
  expLevel: 352,
  expPoints: 1,
  victories3vs3: 14830,
  victoriesSolo: 1843,
  victoriesDuo: 841,
  totalPrestigeLevel: 35,
  ranked: {
    seasonId: 13,
    current: { rank: "MASTERS_2", elo: 9250 },
    highestSeason: { rank: "MASTERS_3", elo: 9512 },
    highestAllTime: { rank: "PRO", elo: 11979 },
  },
  fame: { fame: 66242, tierName: "SOLAR", tier: "SOLAR", tierLevel: 2, tierImageUrl: "https://cdn.test/fame.webp" },
  club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임" },
};

function battle(o: Partial<Battle>): Battle {
  return {
    battleTime: "2026-12-07T23:00:00.000Z",
    event: null,
    mode: "GEM_GRAB",
    type: "RANKED",
    result: null,
    duration: 120,
    starPlayerTag: null,
    rank: null,
    trophyChange: null,
    teams: [],
    resultType: "RESULT",
    ...o,
  };
}

describe("toProfileView", () => {
  it("레벨 · 프레스티지 · 명성 · 승리 수 · 클럽(고정 그림 링크)", () => {
    const v = toProfileView(PLAYER);
    expect(v).toMatchObject({
      name: "방랑하는고래",
      tag: "#2LYV0CGPJ",
      iconUrl: "https://cdn.test/icon.webp",
      level: "352",
      prestige: "35",
      fame: { label: "태양 명성 II", points: "66,242", imageUrl: "https://cdn.test/fame.webp" },
      victories3vs3: "14,830",
      victoriesSolo: "1,843",
      victoriesDuo: "841",
      victoriesShowdown: "2,684",
      club: { name: "푸른 하늘 모임", href: "/clubs/%23CQRRY22LV" },
    });
  });

  it("명성 등급 이름을 모르면 응답 이름, 명성 · 클럽이 없으면 null", () => {
    const v = toProfileView({
      ...PLAYER,
      fame: { fame: 10, tierName: "NEW TIER", tier: null, tierLevel: null, tierImageUrl: null },
      club: null,
    });
    expect(v.fame).toEqual({ label: "NEW TIER", points: "10", imageUrl: null });
    expect(toProfileView({ ...PLAYER, fame: null }).fame).toBeNull();
    expect(v.club).toBeNull();
  });
});

describe("toRankedKpi", () => {
  it("시즌 · 지금 랭크(그림) · 점수(숫자 글자만) · 시즌 최고와 역대 최고", () => {
    expect(toRankedKpi(PLAYER.ranked)).toEqual({
      label: "경쟁전 시즌 13",
      rank: { name: "마스터 II", iconUrl: "/assets/ranked/masters_2.png" },
      elo: "9,250",
      best: [
        { rank: "마스터 III", elo: "9,512" },
        { rank: "프로", elo: "11,979" },
      ],
    });
  });

  it("시즌 번호가 0 이하이면 번호 없이 '경쟁전'", () => {
    expect(toRankedKpi({ ...PLAYER.ranked!, seasonId: 0 })?.label).toBe("경쟁전");
    expect(toRankedKpi({ ...PLAYER.ranked!, seasonId: -1 })?.label).toBe("경쟁전");
    expect(toRankedKpi({ ...PLAYER.ranked!, seasonId: 1 })?.label).toBe("경쟁전 시즌 1");
  });

  it("경쟁전 기록이 없으면 null, 랭크가 비면 그 자리를 뺀다", () => {
    expect(toRankedKpi(null)).toBeNull();
    const kpi = toRankedKpi({
      seasonId: 13,
      current: { rank: null, elo: 0 },
      highestSeason: { rank: null, elo: 0 },
      highestAllTime: { rank: "GOLD_3", elo: 185 },
    });
    expect(kpi?.rank).toBeNull();
    expect(kpi?.best).toEqual([{ rank: "골드 III", elo: "185" }]);
  });
});

describe("toRecentKpis", () => {
  it("최근 25전투 승률(승 ÷ (승 + 패), 정수 %) · 승패 · 트로피 변동 합", () => {
    const list = [
      battle({ result: "victory", trophyChange: 8 }),
      battle({ result: "victory", trophyChange: 9 }),
      battle({ result: "defeat", trophyChange: -6 }),
      battle({ result: "draw", trophyChange: 0 }),
      battle({ result: null, trophyChange: null }),
    ];
    expect(toRecentKpis(list)).toEqual({ winRate: "67%", record: "2승 1패", trophyChange: "+11" });
  });

  it("26번째 전투부터는 세지 않는다", () => {
    const list = [
      ...Array.from({ length: 25 }, () => battle({ result: "defeat", trophyChange: -1 })),
      battle({ result: "victory", trophyChange: 100 }),
    ];
    expect(toRecentKpis(list)).toEqual({ winRate: "0%", record: "0승 25패", trophyChange: "−25" });
  });

  it("전투가 없거나 승 + 패가 0 이면 승률 · 승패는 null('–'), 트로피 변동은 전투가 없을 때만 null", () => {
    expect(toRecentKpis([])).toEqual({ winRate: null, record: null, trophyChange: null });
    expect(toRecentKpis([battle({ result: "draw", trophyChange: 0 })])).toEqual({
      winRate: null,
      record: null,
      trophyChange: "0",
    });
  });
});
