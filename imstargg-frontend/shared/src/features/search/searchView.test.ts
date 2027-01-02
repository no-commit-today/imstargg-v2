import { describe, expect, it } from "vitest";
import type { Player } from "@/domains/player/model";
import type { SearchView } from "./runSearch";
import { orderedPlayers, pagedQueryOf, visibleSearchGroups } from "./searchView";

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

describe("visibleSearchGroups", () => {
  it("차례는 브롤러 → 이벤트 → 플레이어 → 클럽이고, 실패한 묶음은 둔다", () => {
    const failed = { status: "error" } as const;
    expect(visibleSearchGroups(view({ players: failed, clubs: failed, brawlers: failed, events: failed }))).toEqual([
      "brawlers",
      "events",
      "players",
      "clubs",
    ]);
  });
});
