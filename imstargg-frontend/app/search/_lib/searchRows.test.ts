import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { SearchView } from "@/features/search/runSearch";
import {
  brawlerSearchRow,
  clubSearchRow,
  eventSearchRow,
  orderedPlayers,
  pagedQueryOf,
  playerSearchRow,
  searchHeading,
  visibleGroups,
} from "./searchRows";

// 합성 값만 쓴다.
const player = (over: Partial<Player> = {}): Player => ({
  tag: "#y2r8qpl9c",
  name: "콜트장인",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: "https://cdn.test/icon.png",
  trophies: 42096,
  highestTrophies: 42096,
  expLevel: 100,
  expPoints: 1,
  victories3vs3: 0,
  victoriesSolo: 0,
  victoriesDuo: 0,
  totalPrestigeLevel: 0,
  ranked: null,
  fame: null,
  club: null,
  ...over,
});
const club: Club = {
  tag: "#2PQ9L8YV",
  name: "콜트 연구회",
  description: "",
  type: "OPEN",
  badgeId: 8000000,
  badgeImageUrl: null,
  requiredTrophies: 0,
  trophies: 812440,
  members: Array.from({ length: 27 }, (_, i) => ({ tag: `#2P${i}`, name: `m${i}`, nameColor: null, role: "MEMBER" as const, trophies: 1, iconId: 1, iconImageUrl: null })),
};
const colt: Brawler = { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: "https://cdn.test/p.webp", pinImageUrl: null };
const event: BattleEvent = { id: 15000001, mode: { id: 2, name: "하이스트", iconImageUrl: "https://cdn.test/m.png", resultType: "RESULT", colorKey: "heist" }, mapName: "뜨거운 감자", mapImageUrl: null };

const view = (over: Partial<SearchView>): SearchView => ({
  query: "콜트",
  mode: "name",
  tag: null,
  players: { status: "ok", items: [], hasMore: false },
  clubs: { status: "ok", items: [], hasMore: false },
  brawlers: { status: "ok", items: [], hasMore: false },
  events: { status: "ok", items: [], hasMore: false },
  loadable: { player: false, club: false },
  empty: false,
  ...over,
});

describe("searchHeading", () => {
  it("검색어가 있으면 작은따옴표로 감싼 '… 검색 결과'(보드 h1), 없으면 '통합 검색'", () => {
    expect(searchHeading("콜트")).toBe("'콜트' 검색 결과");
    expect(searchHeading("")).toBe("통합 검색");
  });
});

describe("playerSearchRow", () => {
  it("태그는 정규화, 클럽 · 랭크는 없으면 null, 트로피는 숫자 글자", () => {
    expect(playerSearchRow(player())).toEqual({
      key: "#Y2R8QPL9C",
      name: "콜트장인",
      href: "/players/%23Y2R8QPL9C",
      iconUrl: "https://cdn.test/icon.png",
      tag: "#Y2R8QPL9C",
      club: null,
      rank: null,
      trophies: "42,096",
    });
  });

  it("이번 시즌 경쟁전 랭크(그림 · 이름)와 클럽 이름", () => {
    const row = playerSearchRow(
      player({
        club: { tag: "#2PQ9L8YV", name: "브롤 연구소" },
        ranked: {
          seasonId: 1,
          current: { rank: "MASTERS_2", elo: 1 },
          highestSeason: { rank: null, elo: 0 },
          highestAllTime: { rank: null, elo: 0 },
        },
      }),
    );
    expect(row.club).toBe("브롤 연구소");
    expect(row.rank).toEqual({ label: "마스터 II", imageUrl: "/assets/ranked/masters_2.png" });
  });
});

describe("clubSearchRow · brawlerSearchRow · eventSearchRow", () => {
  it("클럽: 배지 · 태그 · '· 멤버 n/30' · 트로피", () => {
    expect(clubSearchRow(club)).toEqual({
      key: "#2PQ9L8YV",
      name: "콜트 연구회",
      href: "/clubs/%232PQ9L8YV",
      badgeUrl: null,
      tag: "#2PQ9L8YV",
      members: "· 멤버 27/30",
      trophies: "812,440",
    });
  });

  it("브롤러: 희귀도 · 역할 아이콘 · 티어 · 승률(표본 부족 · 통계 실패면 null)", () => {
    expect(brawlerSearchRow({ brawler: colt, tier: "S", winRate: 0.558 })).toEqual({
      key: "16000001",
      name: "콜트",
      href: "/brawlers/16000001",
      rarity: "rare",
      portraitUrl: "https://cdn.test/p.webp",
      roleName: "대미지 딜러",
      roleIconUrl: "/assets/icon_class_damage.svg",
      tier: "S",
      winRate: "55.8%",
    });
    expect(brawlerSearchRow({ brawler: colt, tier: null, winRate: null })).toMatchObject({ tier: null, winRate: null });
  });

  it("이벤트: 맵 이름 · 모드 이름 · 모드 그림 · 모드 색 키", () => {
    expect(eventSearchRow(event)).toEqual({
      key: "15000001",
      name: "뜨거운 감자",
      href: "/events/15000001",
      modeName: "하이스트",
      modeIconUrl: "https://cdn.test/m.png",
      modeKey: "heist",
    });
    expect(eventSearchRow({ ...event, mode: null })).toMatchObject({ modeName: null, modeIconUrl: null, modeKey: null });
  });
});

describe("pagedQueryOf · orderedPlayers", () => {
  it("더 보기 무한 쿼리의 검색어는 서버가 첫 쪽을 부른 글자다: 이름 검색은 검색어, 태그 검색은 정규화한 태그", () => {
    expect(pagedQueryOf(view({}))).toBe("콜트");
    expect(pagedQueryOf(view({ query: "#2pq9l8yv", mode: "tag", tag: "#2PQ9L8YV" }))).toBe("#2PQ9L8YV");
    expect(pagedQueryOf(view({ query: "2pq9l8yv", mode: "bareTag", tag: "#2PQ9L8YV" }))).toBe("#2PQ9L8YV");
  });

  it("이름 검색은 이름이 꼭 맞는 플레이어를 맨 앞에(다시 받아 순서가 바뀌어도 같다), 태그 검색은 그대로", () => {
    const a = player({ tag: "#A", name: "콜트장인" });
    const b = player({ tag: "#B", name: "콜트" });
    expect(orderedPlayers(view({}), [a, b]).map((p) => p.tag)).toEqual(["#B", "#A"]);
    expect(orderedPlayers(view({ mode: "tag", tag: "#B" }), [a, b]).map((p) => p.tag)).toEqual(["#A", "#B"]);
  });
});

describe("visibleGroups", () => {
  it("숨김 · 0건(불러오기 줄도 없음)인 묶음은 빼고, 실패한 묶음은 둔다. 차례는 브롤러 · 이벤트 · 플레이어 | 클럽", () => {
    const v = view({
      players: { status: "ok", items: [player()], hasMore: false },
      clubs: { status: "error" },
      brawlers: { status: "ok", items: [{ brawler: colt, tier: null, winRate: null }], hasMore: false },
      events: { status: "ok", items: [], hasMore: false },
    });
    expect(visibleGroups(v)).toEqual({ main: ["brawlers", "players"], side: ["clubs"] });
  });

  it("태그 검색: 브롤러 · 이벤트는 숨김, 0건이어도 불러오기 줄이 있으면 둔다", () => {
    const v = view({
      mode: "tag",
      tag: "#2PQ9L8YV",
      brawlers: { status: "hidden" },
      events: { status: "hidden" },
      clubs: { status: "ok", items: [club], hasMore: false },
      loadable: { player: true, club: false },
    });
    expect(visibleGroups(v)).toEqual({ main: ["players"], side: ["clubs"] });
    expect(visibleGroups({ ...v, loadable: { player: false, club: false } })).toEqual({ main: [], side: ["clubs"] });
  });
});
