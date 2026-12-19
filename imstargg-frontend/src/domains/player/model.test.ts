import { describe, it, expect } from "vitest";
import { toPlayer, toPlayerBrawler } from "@/domains/player/model";
import type { PlayerResponse, PlayerBrawlerResponse } from "@/domains/player/dto";

const dto: PlayerResponse = {
  tag: "#88J8Q9RPV",
  name: "Hero",
  nameColor: "0xff",
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 60000,
  highestTrophies: 65000,
  expLevel: 300,
  expPoints: 999,
  qualifiedFromChampionshipChallenge: true,
  victories3vs3: 1000,
  victoriesSolo: 200,
  victoriesDuo: 100,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 50,
  fame: 0,
  fameTierName: "",
  fameTier: null,
  fameTierLevel: null,
  fameTierImageUrl: null,
  rankedSeasonId: 51,
  rankedRank: null,
  rankedElo: 0,
  highestSeasonRankedRank: null,
  highestSeasonRankedElo: 0,
  highestAllTimeRankedRank: null,
  highestAllTimeRankedElo: 0,
  club: { tag: "#2U8CVLQQ9", name: "MyClub" },
};

describe("toPlayer", () => {
  it("maps base fields", () => {
    const p = toPlayer(dto);
    expect(p.tag).toBe("#88J8Q9RPV");
    expect(p.name).toBe("Hero");
    expect(p.trophies).toBe(60000);
    expect(p.club).toEqual({ tag: "#2U8CVLQQ9", name: "MyClub" });
  });
  it("handles null club", () => {
    expect(toPlayer({ ...dto, club: null }).club).toBeNull();
  });
  it("이름 · 클럽 이름의 색 코드를 지우고, 보이는 글자가 없으면 각자의 태그를 쓴다", () => {
    const colored = toPlayer({ ...dto, name: "<c5>이름</c>", club: { tag: "#AAAA2222", name: "앞<c3>클럽</c>" } });
    expect(colored.name).toBe("이름");
    expect(colored.club).toEqual({ tag: "#AAAA2222", name: "앞클럽" });
    const blank = toPlayer({ ...dto, tag: "#AAAA1111", name: "\u3164", club: { tag: "#AAAA2222", name: "\u3000" } });
    expect(blank.name).toBe("#AAAA1111");
    expect(blank.club).toEqual({ tag: "#AAAA2222", name: "#AAAA2222" });
  });

  const rankedFameDto: PlayerResponse = {
    ...dto,
    fame: 66242,
    fameTierName: "SOLAR FAME II",
    fameTier: "SOLAR",
    fameTierLevel: 2,
    fameTierImageUrl: "https://cdn.test/player/icon/28000402.png",
    rankedSeasonId: 51,
    rankedRank: "MASTERS_2",
    rankedElo: 9250,
    highestSeasonRankedRank: "MASTERS_3",
    highestSeasonRankedElo: 9512,
    highestAllTimeRankedRank: "PRO",
    highestAllTimeRankedElo: 11979,
  };

  it("명성 원문 이름이 빈 문자열이면 ranked 와 fame 이 null 이다", () => {
    const p = toPlayer({ ...rankedFameDto, fameTierName: "" });
    expect(p.ranked).toBeNull();
    expect(p.fame).toBeNull();
  });

  it("명성 · 경쟁전 필드를 ranked 와 fame 으로 옮긴다", () => {
    const p = toPlayer(rankedFameDto);
    expect(p.ranked).toEqual({
      seasonId: 51,
      current: { rank: "MASTERS_2", elo: 9250 },
      highestSeason: { rank: "MASTERS_3", elo: 9512 },
      highestAllTime: { rank: "PRO", elo: 11979 },
    });
    expect(p.fame).toEqual({
      fame: 66242,
      tierName: "SOLAR FAME II",
      tier: "SOLAR",
      tierLevel: 2,
      tierImageUrl: "https://cdn.test/player/icon/28000402.png",
    });
  });

  it("null 랭크와 모르는 등급은 null 로 옮긴다", () => {
    const p = toPlayer({
      ...rankedFameDto,
      rankedRank: null,
      fameTier: null,
      fameTierLevel: null,
      fameTierImageUrl: null,
      fameTierName: "COSMIC FAME I",
    });
    expect(p.ranked?.current.rank).toBeNull();
    expect(p.fame?.tier).toBeNull();
    expect(p.fame?.tierName).toBe("COSMIC FAME I");
  });
});

const brawlerDto: PlayerBrawlerResponse = {
  brawler: {
    id: 16000000,
    name: { ko: "쉘리", en: "SHELLY" },
    rarity: "STARTING_BRAWLER",
    role: "DAMAGE_DEALER",
    portraitImageUrl: "https://img/shelly.png", pinImageUrl: null,
  },
  power: 11,
  rank: 30,
  trophies: 700,
  highestTrophies: 1200,
  prestigeLevel: 3,
  gadgets: [],
  gears: [],
  starPowers: [],
  hyperCharge: null,
  buffies: null,
};

describe("toPlayerBrawler", () => {
  it("maps brawler meta fields", () => {
    const b = toPlayerBrawler(brawlerDto);
    expect(b.brawler?.name).toBe("쉘리");
    expect(b.power).toBe(11);
    expect(b.brawler?.rarity).toBe("STARTING_BRAWLER");
    expect(b.brawler?.portraitImageUrl).toBe("https://img/shelly.png");
  });
  it("falls back to English when ko missing", () => {
    const noKo = {
      ...brawlerDto,
      brawler: { ...brawlerDto.brawler!, name: { en: "SHELLY" } },
    };
    expect(toPlayerBrawler(noKo).brawler?.name).toBe("SHELLY");
  });
  it("handles null brawler", () => {
    const b = toPlayerBrawler({ ...brawlerDto, brawler: null });
    expect(b.brawler).toBeNull();
  });
  it("maps owned item collections", () => {
    const withItems: PlayerBrawlerResponse = {
      ...brawlerDto,
      gadgets: [
        { item: { id: 1, name: { ko: "가젯1" }, imageUrl: null }, owned: true },
        { item: { id: 2, name: { ko: "가젯2" }, imageUrl: null }, owned: false },
      ],
    };
    const b = toPlayerBrawler(withItems);
    expect(b.gadgets).toHaveLength(2);
    expect(b.gadgets[0].owned).toBe(true);
    expect(b.gadgets[1].owned).toBe(false);
    expect(b.gadgets[0].item.id).toBe(1);
  });
  it("gears 의 rarity 를 도메인 모델에 패스스루한다", () => {
    const withGears: PlayerBrawlerResponse = {
      ...brawlerDto,
      gears: [
        { item: { id: 10, name: { ko: "기어1" }, rarity: "EPIC", imageUrl: null }, owned: true },
        { item: { id: 11, name: { ko: "기어2" }, rarity: "MYTHIC", imageUrl: null }, owned: false },
      ],
    };
    const b = toPlayerBrawler(withGears);
    expect(b.gears.map((g) => g.item.rarity)).toEqual(["EPIC", "MYTHIC"]);
    expect(b.gears[0].owned).toBe(true);
    expect(b.gears[1].owned).toBe(false);
  });
});

describe("toPlayer 의 아이콘 주소", () => {
  it("주소가 있으면 옮긴다", () => {
    const p = toPlayer({ ...dto, iconImageUrl: "https://cdn.test/player/icon/28000000.png" });
    expect(p.iconImageUrl).toBe("https://cdn.test/player/icon/28000000.png");
    expect(p.iconId).toBe(28000000);
  });

  it("null 이면 null 이다", () => {
    expect(toPlayer({ ...dto, iconImageUrl: null }).iconImageUrl).toBeNull();
  });
});
