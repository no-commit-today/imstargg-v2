import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import {
  toBrawlerRanking,
  toClubRanking,
  toPlayerRanking,
  type ClubRanking,
  type PlayerRanking,
} from "@/domains/ranking/model";
import brawlerRankings from "../../../tests/fixtures/api/rankings/brawlers.json";
import clubRankings from "../../../tests/fixtures/api/rankings/clubs.json";
import playerRankings from "../../../tests/fixtures/api/rankings/players.json";
import {
  COUNTRY_OPTIONS,
  RANKING_PAGE,
  brawlerOptions,
  clubRankingRow,
  pickBrawlerId,
  playerRankingRow,
  rankingTableLabel,
} from "./rankingRows";

const players: PlayerRanking[] = playerRankings.content.map((r) => toPlayerRanking(r as Parameters<typeof toPlayerRanking>[0]));
const clubs: ClubRanking[] = clubRankings.content.map((r) => toClubRanking(r as Parameters<typeof toClubRanking>[0]));

const brawler = (id: number, name: string): Brawler => ({
  id,
  name,
  rarity: "RARE",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
});

describe("playerRankingRow", () => {
  it("순위 · 변동 · 플레이어(아이콘 · 작은 줄 클럽) · 트로피, 행은 플레이어 상세로", () => {
    expect(playerRankingRow(players[1])).toEqual({
      key: players[1].player.tag,
      rank: 2,
      change: -1,
      name: players[1].player.name,
      href: `/players/${encodeURIComponent(players[1].player.tag)}`,
      type: "player",
      imageUrl: players[1].player.iconImageUrl,
      sub: players[1].player.clubName,
      subNum: null,
      trophies: "79,590",
    });
  });

  it("지난 랭킹에 없던 줄(rankChange null)은 '신규', 0 은 변동 없음(보드 · 결정 기록 41장)", () => {
    expect(players[0].rankChange).toBeNull();
    expect(playerRankingRow(players[0]).change).toBe("new");
    expect(playerRankingRow({ ...players[0], rankChange: 0 }).change).toBe(0);
  });

  it("클럽이 없으면 작은 줄 '클럽 없음'", () => {
    expect(playerRankingRow({ ...players[0], player: { ...players[0].player, clubName: " " } }).sub).toBe("클럽 없음");
  });

  it("브롤러 랭킹 줄도 같은 모양이다(트로피는 그 브롤러의 트로피)", () => {
    const row = playerRankingRow(toBrawlerRanking(brawlerRankings.content[0] as Parameters<typeof toBrawlerRanking>[0]));
    expect(row.rank).toBe(1);
    expect(row.trophies).toBe("2,400");
  });
});

describe("clubRankingRow", () => {
  it("작은 줄은 태그 + '· 멤버 n/30'(DataTable sub-text · sub-num), 얼굴은 배지, 행은 클럽 상세로", () => {
    expect(clubRankingRow(clubs[0])).toEqual({
      key: clubs[0].tag,
      rank: 1,
      change: "new",
      name: clubs[0].name,
      href: `/clubs/${encodeURIComponent(clubs[0].tag)}`,
      type: "club",
      imageUrl: clubs[0].badgeImageUrl,
      sub: clubs[0].tag,
      subNum: `· 멤버 ${clubs[0].memberCount}/30`,
      trophies: "3,200,000",
    });
  });
});

describe("rankingTableLabel", () => {
  it("보드의 표 이름: '{국가} 플레이어 트로피 랭킹', 클럽 · 브롤러도 같은 꼴", () => {
    expect(rankingTableLabel("kr", "플레이어")).toBe("한국 플레이어 트로피 랭킹");
    expect(rankingTableLabel("global", "클럽")).toBe("글로벌 클럽 트로피 랭킹");
    expect(rankingTableLabel("jp", "콜트")).toBe("일본 콜트 트로피 랭킹");
  });
});

describe("국가 · 브롤러 셀렉트", () => {
  it("한 번에 보이는 줄은 20(보드), 국가는 글로벌부터", () => {
    expect(RANKING_PAGE).toBe(20);
    expect(COUNTRY_OPTIONS.map((o) => o.value)).toEqual(["global", "kr", "cn", "jp", "de", "us"]);
    expect(COUNTRY_OPTIONS[1]).toEqual({ value: "kr", label: "한국" });
  });

  it("브롤러 셀렉트는 받은 목록 순서 그대로(첫 브롤러가 기본값), 값은 id 글자", () => {
    expect(brawlerOptions([brawler(16000000, "쉘리"), brawler(16000001, "콜트")])).toEqual([
      { value: "16000000", label: "쉘리" },
      { value: "16000001", label: "콜트" },
    ]);
  });

  it("브롤러 셀렉트는 기본 핀을 이름 앞에 둔다. 핀이 없으면 이름만", () => {
    const pin = "https://cdn.example/shelly-pin.png";
    const options = brawlerOptions([{ ...brawler(16000000, "쉘리"), pinImageUrl: pin }, brawler(16000001, "콜트")]);
    expect(options.map((o) => o.iconUrl)).toEqual([pin, undefined]);
  });

  it("주소의 brawler 가 목록에 없거나 비었거나 숫자가 아니면 첫 브롤러", () => {
    const list = [brawler(16000000, "쉘리"), brawler(16000001, "콜트")];
    expect(pickBrawlerId(list, "16000001")).toBe(16000001);
    expect(pickBrawlerId(list, "")).toBe(16000000);
    expect(pickBrawlerId(list, "99")).toBe(16000000);
    expect(pickBrawlerId(list, "abc")).toBe(16000000);
    expect(pickBrawlerId([], "16000001")).toBeNull();
  });
});
