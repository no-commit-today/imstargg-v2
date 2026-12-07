import { normalizeTag } from "@/lib/tag";

type Params = Record<string, unknown>;

/**
 * 모든 쿼리 키의 단일 출처. 키는 `queryKeys` 로만 만든다(ESLint 가 인라인 배열을 막는다).
 * 플레이어 · 클럽 키는 태그 단위로 묶인다: `byTag(tag)` = [종류, 정규화한 태그], 그 아래 키는 그 뒤에 붙는다.
 * 검색: `search(q, 5)` 는 일반 쿼리(드롭다운 미리보기), `search(q, 20)` 은 무한 쿼리(결과 · 더 보기). 한 키를 두 모양으로 쓰지 않는다.
 */
export const queryKeys = {
  brawler: {
    all: ["brawler"] as const,
    list: () => [...queryKeys.brawler.all, "list"] as const,
    detail: (id: number | string) => [...queryKeys.brawler.all, "detail", String(id)] as const,
    info: (id: number | string) => [...queryKeys.brawler.all, "info", String(id)] as const,
    search: (name: string) => [...queryKeys.brawler.all, "search", name] as const,
  },
  event: {
    all: ["event"] as const,
    rotation: () => [...queryKeys.event.all, "rotation"] as const,
    ranked: () => [...queryKeys.event.all, "ranked"] as const,
    detail: (id: number | string) => [...queryKeys.event.all, "detail", String(id)] as const,
    search: (name: string) => [...queryKeys.event.all, "search", name] as const,
  },
  season: {
    all: ["season"] as const,
    brawlPass: () => [...queryKeys.season.all, "brawl-pass"] as const,
    ranked: () => [...queryKeys.season.all, "ranked"] as const,
  },
  player: {
    all: ["player"] as const,
    byTag: (tag: string) => [...queryKeys.player.all, normalizeTag(tag)] as const,
    detail: (tag: string) => [...queryKeys.player.byTag(tag), "detail"] as const,
    battles: (tag: string) => [...queryKeys.player.byTag(tag), "battles"] as const,
    brawlers: (tag: string) => [...queryKeys.player.byTag(tag), "brawlers"] as const,
    seasonStats: (tag: string, type: "trophy" | "ranked", season: string) =>
      [...queryKeys.player.byTag(tag), "season-stats", type, season] as const,
    // 옛 화면용: 역할별 통계. 플레이어 태스크(5)가 `seasonStats` 와 함께 정리한다.
    seasonRoleStats: (tag: string, type: "trophy" | "ranked", season: string) =>
      [...queryKeys.player.byTag(tag), "season-role-stats", type, season] as const,
    renewal: (tag: string) => [...queryKeys.player.byTag(tag), "renewal"] as const,
    search: (q: string, limit: number) => [...queryKeys.player.all, "search", q, limit] as const,
  },
  club: {
    all: ["club"] as const,
    byTag: (tag: string) => [...queryKeys.club.all, normalizeTag(tag)] as const,
    detail: (tag: string) => [...queryKeys.club.byTag(tag), "detail"] as const,
    renewal: (tag: string) => [...queryKeys.club.byTag(tag), "renewal"] as const,
    search: (q: string, limit: number) => [...queryKeys.club.all, "search", q, limit] as const,
  },
  ranking: {
    all: ["ranking"] as const,
    players: (country: string) => [...queryKeys.ranking.all, "players", country] as const,
    clubs: (country: string) => [...queryKeys.ranking.all, "clubs", country] as const,
    brawlers: (brawlerId: number | string, country: string) =>
      [...queryKeys.ranking.all, "brawlers", String(brawlerId), country] as const,
  },
  statistics: {
    all: ["statistics"] as const,
    patches: () => [...queryKeys.statistics.all, "patches"] as const,
    brawlerResult: (p: Params) => [...queryKeys.statistics.all, "brawler-result", p] as const,
    brawlerRank: (p: Params) => [...queryKeys.statistics.all, "brawler-rank", p] as const,
    pairResult: (p: Params) => [...queryKeys.statistics.all, "pair-result", p] as const,
    trioResult: (p: Params) => [...queryKeys.statistics.all, "trio-result", p] as const,
    enemyResult: (p: Params) => [...queryKeys.statistics.all, "enemy-result", p] as const,
    itemOwnership: (p: Params) => [...queryKeys.statistics.all, "item-ownership", p] as const,
  },
  // 옛 SearchableInput 용. 검색 기능 태스크가 이 입력을 바꿀 때 지운다.
  liveSearch: (kind: string, query: string) => ["live-search", kind, query] as const,
} as const;
