import { describe, it, expect } from "vitest";
import { toBattle } from "@/domains/battle/model";
import type { BattleResponse } from "@/domains/battle/dto";

const baseDto: BattleResponse = {
  battleTime: "2026-04-29T11:00:00Z",
  event: {
    id: 1,
    mode: { id: 10, name: { ko: "젬 그랩", en: "Gem Grab" }, iconImageUrl: "x.png", resultType: "RESULT", colorKey: "gem-grab" },
    mapName: { ko: "다이아몬드 광산", en: "Diamond Mine" },
    brawlStarsMapName: "Diamond Mine",
    mapImageUrl: null,
  },
  mode: "GEM_GRAB",
  type: "RANKED",
  result: "VICTORY",
  duration: 120,
  starPlayerTag: "#A1",
  rank: null,
  trophyChange: 9,
  teams: [
    [
      { tag: "#A1", name: "P1", rankedRank: null, brawler: { brawler: null, power: 11, trophies: 700, trophyChange: 9 } },
    ],
    [
      { tag: "#B1", name: "P2", rankedRank: null, brawler: { brawler: null, power: 10, trophies: 500, trophyChange: -6 } },
    ],
  ],
};

describe("toBattle", () => {
  const withPlayer = (over: Partial<BattleResponse["teams"][number][number]>) =>
    toBattle({ ...baseDto, teams: [[{ ...baseDto.teams[0][0], ...over }]] }).teams[0][0];
  const MORTIS = { id: 16000011, name: { ko: "모티스", en: "MORTIS" }, rarity: "MYTHIC", role: "ASSASSIN", portraitImageUrl: null, pinImageUrl: "pin/16000011" } as const;

  it("팀원의 전투 수치를 옮기고, 진짜 0 은 값이다", () => {
    expect(withPlayer({ stats: { kills: 6, deaths: 2, damageDealt: 58340 } }).stats).toEqual({ kills: 6, deaths: 2, damageDealt: 58340 });
    expect(withPlayer({ stats: { kills: 0, deaths: 0, damageDealt: 0 } }).stats).toEqual({ kills: 0, deaths: 0, damageDealt: 0 });
  });

  it("팀원이 밴한 브롤러를 옮긴다", () => {
    expect(withPlayer({ bannedBrawler: MORTIS }).bannedBrawler).toMatchObject({ id: 16000011, name: "모티스", pinImageUrl: "pin/16000011" });
  });

  it("전투 수치 · 밴이 null 이거나 필드가 없으면(옛 응답) null", () => {
    expect(withPlayer({ stats: null, bannedBrawler: null })).toMatchObject({ stats: null, bannedBrawler: null });
    expect(withPlayer({})).toMatchObject({ stats: null, bannedBrawler: null });
  });

  it("결과를 victory · defeat · draw 로 옮기고 모르는 값 · 없음은 null", () => {
    expect(toBattle(baseDto).result).toBe("victory");
    expect(toBattle({ ...baseDto, result: "DEFEAT" }).result).toBe("defeat");
    expect(toBattle({ ...baseDto, result: "DRAW" }).result).toBe("draw");
    expect(toBattle({ ...baseDto, result: null }).result).toBeNull();
    expect(toBattle({ ...baseDto, result: "TIE" as "DRAW" }).result).toBeNull();
  });

  it("rank 가 null 이면 resultType=RESULT", () => {
    const sut = toBattle(baseDto);
    expect(sut.resultType).toBe("RESULT");
    expect(sut.rank).toBeNull();
  });

  it("rank 가 있으면 resultType=RANK", () => {
    const sut = toBattle({ ...baseDto, rank: 3, result: null });
    expect(sut.resultType).toBe("RANK");
    expect(sut.rank).toBe(3);
  });

  it("event.mapName / modeName 은 한국어 우선 추출", () => {
    const sut = toBattle(baseDto);
    expect(sut.event?.mapName).toBe("다이아몬드 광산");
    expect(sut.event?.modeName).toBe("젬 그랩");
    expect(sut.event?.modeIconUrl).toBe("x.png");
    expect(sut.event?.modeId).toBe(baseDto.event!.mode!.id);
  });

  it("event.mapName 메시지가 비면 원본 맵 이름을 쓴다", () => {
    const sut = toBattle({ ...baseDto, event: { ...baseDto.event!, mapName: {} } });
    expect(sut.event?.mapName).toBe("Diamond Mine");
  });

  it("event 가 null 이면 event=null", () => {
    const sut = toBattle({ ...baseDto, event: null });
    expect(sut.event).toBeNull();
  });

  it("event.mode 가 null 이면 modeName/modeIconUrl 모두 null", () => {
    const sut = toBattle({
      ...baseDto,
      event: { id: 1, mode: null, mapName: { ko: "맵", en: "Map" }, brawlStarsMapName: "Map", mapImageUrl: null },
    });
    expect(sut.event?.modeName).toBeNull();
    expect(sut.event?.modeIconUrl).toBeNull();
    expect(sut.event?.modeId).toBeNull();
    expect(sut.event?.mapName).toBe("맵");
  });

  it("빈 teams 처리", () => {
    const sut = toBattle({ ...baseDto, teams: [] });
    expect(sut.teams).toEqual([]);
  });

  it("teams 의 각 플레이어가 BattlePlayer 형태로 매핑됨", () => {
    const sut = toBattle(baseDto);
    expect(sut.teams).toHaveLength(2);
    expect(sut.teams[0][0].tag).toBe("#A1");
    expect(sut.teams[0][0].brawler.power).toBe(11);
    expect(sut.teams[0][0].brawler.trophyChange).toBe(9);
  });

  it("선수 이름의 색 코드를 지우고, 보이는 글자가 없으면 선수 태그를 쓴다", () => {
    const player = baseDto.teams[0][0];
    const sut = toBattle({
      ...baseDto,
      teams: [[{ ...player, name: "<c5>이름</c>" }], [{ ...player, tag: "#AAAA1111", name: "\u3164\u3164" }]],
    });
    expect(sut.teams[0][0].name).toBe("이름");
    expect(sut.teams[1][0].name).toBe("#AAAA1111");
  });
});
