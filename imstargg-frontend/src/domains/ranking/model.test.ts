import { describe, expect, it } from "vitest";
import { toBrawlerRanking, toClubRanking, toPlayerRanking, toRankingPlayer } from "@/domains/ranking/model";

const playerDto = {
  tag: "#ABC",
  name: "Player",
  nameColor: "0xffffffff",
  iconId: 28000000,
  clubName: "MyClub",
};

describe("toRankingPlayer", () => {
  it("DTO 필드를 그대로 매핑한다", () => {
    expect(toRankingPlayer(playerDto)).toEqual({
      tag: "#ABC",
      name: "Player",
      nameColor: "0xffffffff",
      iconId: 28000000,
      iconImageUrl: null,
      clubName: "MyClub",
    });
  });

  it("nameColor null 허용", () => {
    expect(toRankingPlayer({ ...playerDto, nameColor: null }).nameColor).toBeNull();
  });

  it("이름의 색 코드를 지우고, 보이는 글자가 없으면 플레이어 태그를 쓴다", () => {
    expect(toRankingPlayer({ ...playerDto, name: "<c5>이름</c>" }).name).toBe("이름");
    expect(toRankingPlayer({ ...playerDto, tag: "#AAAA1111", name: "\u3164" }).name).toBe("#AAAA1111");
  });

  it("클럽 이름은 클럽 태그가 없어 색 코드만 지운다(빈 이름은 빈 그대로)", () => {
    expect(toRankingPlayer({ ...playerDto, clubName: "앞<c3>클럽</c>" }).clubName).toBe("앞클럽");
    expect(toRankingPlayer({ ...playerDto, clubName: "<c5></c>" }).clubName).toBe("");
  });
});

describe("toPlayerRanking", () => {
  it("country를 정규화하고 필드를 매핑한다", () => {
    const result = toPlayerRanking({
      country: "kr",
      rank: 1,
      player: playerDto,
      trophies: 50000,
      rankChange: 2,
    });
    expect(result).toEqual({
      country: "kr",
      rank: 1,
      player: {
        tag: "#ABC",
        name: "Player",
        nameColor: "0xffffffff",
        iconId: 28000000,
        iconImageUrl: null,
        clubName: "MyClub",
      },
      trophies: 50000,
      rankChange: 2,
    });
  });

  it("알 수 없는 country는 global로 fallback", () => {
    const result = toPlayerRanking({
      country: "fr",
      rank: 1,
      player: playerDto,
      trophies: 50000,
      rankChange: null,
    });
    expect(result.country).toBe("global");
    expect(result.rankChange).toBeNull();
  });
});

describe("toBrawlerRanking", () => {
  it("brawlerId를 포함해 매핑한다", () => {
    const result = toBrawlerRanking({
      country: "global",
      brawlerId: 16000000,
      rank: 1,
      player: playerDto,
      trophies: 1500,
      rankChange: -1,
    });
    expect(result.brawlerId).toBe(16000000);
    expect(result.rankChange).toBe(-1);
  });
});

describe("toClubRanking", () => {
  it("클럽 정보를 매핑한다", () => {
    const result = toClubRanking({
      country: "kr",
      tag: "#XYZ",
      name: "ClubName",
      badgeId: 8000000,
      trophies: 1000000,
      rank: 1,
      memberCount: 30,
      rankChange: 0,
    });
    expect(result).toEqual({
      country: "kr",
      tag: "#XYZ",
      name: "ClubName",
      badgeId: 8000000,
      badgeImageUrl: null,
      trophies: 1000000,
      rank: 1,
      memberCount: 30,
      rankChange: 0,
    });
  });
});

describe("랭킹의 아이콘·배지 주소", () => {
  const clubRankingDto = {
    country: "GLOBAL",
    tag: "#CCC1",
    name: "club1",
    badgeId: 8000000,
    trophies: 100,
    rank: 1,
    memberCount: 30,
    rankChange: null,
  };

  it("랭킹 플레이어의 아이콘 주소를 옮긴다", () => {
    const player = toRankingPlayer({ ...playerDto, iconImageUrl: "https://cdn.test/player/icon/28000000.png" });
    expect(player.iconImageUrl).toBe("https://cdn.test/player/icon/28000000.png");
  });

  it("옛 백엔드처럼 아이콘 주소 필드가 없으면 null 로 받는다", () => {
    expect("iconImageUrl" in playerDto).toBe(false);
    expect(toRankingPlayer(playerDto).iconImageUrl).toBeNull();
  });

  it("클럽 랭킹의 배지 주소를 옮긴다", () => {
    const ranking = toClubRanking({ ...clubRankingDto, badgeImageUrl: "https://cdn.test/club/badge/8000000.png" });
    expect(ranking.badgeImageUrl).toBe("https://cdn.test/club/badge/8000000.png");
    expect(ranking.badgeId).toBe(8000000);
  });

  it("옛 백엔드처럼 배지 주소 필드가 없으면 null 로 받는다", () => {
    expect(toClubRanking(clubRankingDto).badgeImageUrl).toBeNull();
    expect(toClubRanking({ ...clubRankingDto, badgeImageUrl: null }).badgeImageUrl).toBeNull();
  });

  it("클럽 랭킹 이름의 색 코드를 지우고, 보이는 글자가 없으면 클럽 태그를 쓴다", () => {
    expect(toClubRanking({ ...clubRankingDto, name: "<c5>이름</c>" }).name).toBe("이름");
    expect(toClubRanking({ ...clubRankingDto, tag: "#AAAA2222", name: "\u3000" }).name).toBe("#AAAA2222");
  });
});
