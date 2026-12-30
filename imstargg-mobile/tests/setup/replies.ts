import brawlers from "@fixtures/brawlers.json";
import clubs from "@fixtures/clubs.json";
import rankedEvents from "@fixtures/events/ranked.json";
import rotation from "@fixtures/events/rotation.json";
import playerBattles from "@fixtures/player-battles.json";
import playerBrawlers from "@fixtures/player-brawlers.json";
import playerBrawlerStats from "@fixtures/player-statistics-brawler.json";
import playerPercentile from "@fixtures/player-statistics-percentile.json";
import players from "@fixtures/players.json";
import brawlerRanking from "@fixtures/rankings/brawlers.json";
import clubRanking from "@fixtures/rankings/clubs.json";
import playerRanking from "@fixtures/rankings/players.json";
import brawlPassSeasons from "@fixtures/seasons/brawl-pass.json";
import rankedSeasons from "@fixtures/seasons/ranked.json";
import enemies from "@fixtures/statistics/enemy/16000001.json";
import patches from "@fixtures/statistics/patches.json";
import rank from "@fixtures/statistics/rank.json";
import brawlerResult from "@fixtures/statistics/result-all.json";
import eventResult from "@fixtures/statistics/result-event.json";
import tags from "@fixtures/tags.json";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { STATS_TIER_RANGES, type StatsTierRange } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { toUrlPath } from "@/lib/tag";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const brawlerStatsReplies = {
  "/v1/statistics/patches": patches,
  [`/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=${patches.content[0]!.patchDate}`]: brawlerResult,
};

/** 홈이 묻는 넷. 이벤트는 지금부터 한 시간 간격으로 끝난다. 그리는 동안 '59분 남음' 이 되지 않게 1분을 더 둔다. */
export function homeReplies(): Record<string, object> {
  const now = Date.now();
  const content = rotation.content.map((item, i) => ({ ...item, endTime: new Date(now + (i + 1) * HOUR + MINUTE).toISOString() }));
  return {
    "/v1/events/rotation": { content },
    "/v1/brawlers": brawlers,
    ...brawlerStatsReplies,
  };
}

/** 이벤트 목록이 묻는 둘. 로테이션은 홈의 것과 같다. */
export function eventsReplies(): Record<string, object> {
  return { "/v1/events/rotation": homeReplies()["/v1/events/rotation"]!, "/v1/events/ranked": rankedEvents };
}

/** 상대만 답하는 브롤러. 티어가 가장 높아 어느 조건에서도 첫 줄이다. */
const FROG = 16000111;

/**
 * 브롤러 목록이 묻는 것. 최신 패치 · 앞 패치 · 마스터+ 는 전투 수와 선더 프로그의 승률 · 상대가 저마다 다르고, 밴률은 마스터+ 에만 있다.
 * 상대는 선더 프로그의 것만 답한다.
 */
export function brawlersReplies(): Record<string, object> {
  const repliesOf = (tierRange: StatsTierRange, patch: number, stats: object, hardest: number) => {
    const filter = { tierRange, patchDate: patches.content[patch]!.patchDate };
    return {
      [`/v1/statistics/brawler/result${buildQuery(filter)}`]: stats,
      [`/v1/statistics/brawler/enemy/result${buildQuery({ brawlerId: FROG, ...filter })}`]: { content: enemies.content.slice(hardest) },
    };
  };
  const statsOf = (totalBattleCount: number, winRate: number, ranked: boolean) => ({
    totalBattleCount,
    items: brawlerResult.items.map((item) => ({ ...item, winRate: item.brawler.id === FROG ? winRate : item.winRate, banRate: ranked ? item.pickRate : null })),
  });
  return {
    "/v1/brawlers": brawlers,
    "/v1/statistics/patches": patches,
    ...repliesOf("TROPHY_1000_PLUS", 0, brawlerResult, 1),
    ...repliesOf("TROPHY_1000_PLUS", 1, statsOf(8_204_116, 0.648, false), 2),
    ...repliesOf("RANKED_MASTERS_PLUS", 0, statsOf(1_284_302, 0.601, true), 3),
  };
}

function completedRenewal(tag: string): RenewalResponse {
  const now = new Date().toISOString();
  return { tag, status: "COMPLETED", progressing: false, canRenew: true, requestedAt: now, executedAt: now, renewedAt: now };
}

const playerOf = (tag: string) => players.content.find((player) => player.tag === tag)!;

/** 전투의 픽스처는 `playerOk` 의 것이라, 픽스처 API 처럼 그 자리를 이 플레이어로 바꾼다. */
function firstBattlesOf(tag: string): typeof playerBattles.content {
  const seed = playerOf(tags.playerOk);
  const text = JSON.stringify(playerBattles.content.slice(0, 25));
  return JSON.parse(text.replaceAll(seed.tag, tag).replaceAll(seed.name, playerOf(tag).name));
}

/** 저장된 플레이어의 화면이 묻는 것. 태그는 픽스처 `tags` 의 이름으로 부른다. */
export function playerReplies(tag: string = tags.playerOk): Record<string, object> {
  const path = `/v1/players/${toUrlPath(tag)}`;
  const statistics = `/v1/statistics/players/${toUrlPath(tag)}`;
  return {
    [path]: playerOf(tag),
    [`${path}/renewal`]: completedRenewal(tag),
    [`${path}/battles?offset=0&limit=25`]: { content: firstBattlesOf(tag), hasNext: true },
    [`${path}/brawlers`]: playerBrawlers,
    [`${statistics}/percentile`]: playerPercentile,
    [`${statistics}/brawler/ranked?seasonNumber=31`]: playerBrawlerStats,
    [`${statistics}/brawler/solo-ranked?seasonId=13`]: playerBrawlerStats,
    "/v1/brawlers": brawlers,
    "/v1/seasons/brawl-pass": brawlPassSeasons,
    "/v1/seasons/ranked": rankedSeasons,
  };
}

/** 저장된 클럽의 화면이 묻는 것. */
export function clubReplies(tag: string = tags.clubOk): Record<string, object> {
  const path = `/v1/clubs/${toUrlPath(tag)}`;
  return {
    [path]: clubs.content.find((club) => club.tag === tag)!,
    [`${path}/renewal`]: completedRenewal(tag),
  };
}

const [seedPlayer, seedClub] = [players.content[0]!, clubs.content[0]!];
/** 이름에 '콜트' 가 든 것 하나씩. 플레이어와 클럽의 값은 시안의 것이다. */
export const COLT = {
  player: { ...seedPlayer, tag: "#VP2GQ0LYC", name: "콜트장인", rankedRank: "MASTERS_2", trophies: 42_096, club: { tag: "#8QJ2CLY0", name: "브롤 연구소" } },
  club: { ...seedClub, tag: "#2PQ9L8YV", name: "콜트 연구회", trophies: 812_440, members: Array.from({ length: 27 }, () => seedClub.members[0]!) },
  brawler: brawlers.content.find(({ id }) => id === 16000001)!,
  event: {
    id: 15000053,
    mode: { id: 2, name: { en: "HEIST", ko: "하이스트" }, iconImageUrl: "https://cdn.imstargg.com/event/mode/icon/2.webp", resultType: "RESULT", colorKey: "heist" },
    mapName: { en: "Colt Vault", ko: "콜트 금고" },
    brawlStarsMapName: "Colt Vault",
    mapImageUrl: null,
  },
};

const TAG_LETTERS = "0289CGJLPQRUVY";
const tagOf = (i: number) => `#2P${TAG_LETTERS[Math.floor(i / 14)]}${TAG_LETTERS[i % 14]}`;
/** 저마다 다른 것 여럿. 이름은 '콜트1' 부터다. */
export const manyColts = {
  players: (count: number) => Array.from({ length: count }, (_, i) => ({ ...COLT.player, tag: tagOf(i), name: `콜트${i + 1}` })),
  clubs: (count: number) => Array.from({ length: count }, (_, i) => ({ ...COLT.club, tag: tagOf(i), name: `콜트 모임${i + 1}` })),
};

type RankingRow = { rank: number; player: object } | { rank: number; name: string };
/**
 * 랭킹이 묻는 것. 글로벌 · 한국 · 일본에 열두 줄씩 있고 중국은 0줄이다. 브롤러별은 쉘리와 콜트만 답한다.
 * 이름은 '한국 클럽3' 처럼 국가 · 종류 · 순위다. 태그가 겹치면 앞 줄이 화면에 남으므로 국가와 종류마다 다르다.
 */
export function rankingsReplies(): Record<string, object> {
  const kinds: readonly (readonly [path: string, name: string, rows: RankingRow[]])[] = [
    ["players", "플레이어", playerRanking.content],
    ["clubs", "클럽", clubRanking.content],
    ["brawlers/16000000", "쉘리", brawlerRanking.content],
    ["brawlers/16000001", "콜트", brawlerRanking.content],
  ];
  const count = 12;
  return Object.fromEntries([
    ["/v1/brawlers", brawlers],
    ...kinds.flatMap(([path, kind, rows], k) => [
      ...Object.entries({ global: "글로벌", kr: "한국", jp: "일본" }).map(([country, label], c) => {
        const content = rows.slice(0, count).map((row, i) => {
          const own = { tag: tagOf((k * 3 + c) * count + i), name: `${label} ${kind}${row.rank}` };
          return "player" in row ? { ...row, country, player: { ...row.player, ...own } } : { ...row, country, ...own };
        });
        return [`/v1/ranking/${path}?country=${country}`, { content }];
      }),
      [`/v1/ranking/${path}?country=cn`, { content: [] }],
    ]),
  ]);
}

type Found = { players?: object[]; clubs?: object[]; brawlers?: object[]; events?: object[] };

/** 통합 검색이 묻는 넷과 브롤러 줄의 통계. 주지 않은 묶음은 0건이고, 20건을 넘으면 다음 쪽도 답한다. 태그로 찾으면 `#` 까지 적는다. */
export function searchReplies(q: string, found: Found = {}, limit: 5 | 20 = 5): Record<string, object> {
  const paged = (path: string, all: object[] = []) => {
    const count = limit === 20 ? Math.max(1, Math.ceil(all.length / limit)) : 1;
    const pages = Array.from({ length: count }, (_, i) => i * limit);
    return Object.fromEntries(pages.map((offset) => [`${path}${buildQuery({ q, offset, limit })}`, { content: all.slice(offset, offset + limit), hasNext: all.length > offset + limit }]));
  };
  const byName = buildQuery({ name: q });
  return {
    ...paged("/v1/player/search", found.players),
    ...paged("/v1/club/search", found.clubs),
    [`/v1/brawler/search${byName}`]: { content: found.brawlers ?? [] },
    [`/v1/event/search${byName}`]: { content: found.events ?? [] },
    ...brawlerStatsReplies,
  };
}

const EVENTS = [...rotation.content.map(({ event }) => event), ...rankedEvents.content];

/** 이벤트 상세가 묻는 것. 로테이션은 홈의 것과 같고, 순위형의 통계는 어느 조건이나 같다. */
export function eventReplies(id: number): Record<string, object> {
  const filters = STATS_TIER_RANGES.flatMap((tierRange) => patches.content.map(({ patchDate }) => ({ tierRange, patchDate })));
  return {
    ...Object.fromEntries(filters.map((filter) => [`/v1/statistics/brawler/rank${buildQuery({ eventId: id, ...filter })}`, rank])),
    [`/v1/events/${id}`]: EVENTS.find((event) => event.id === id)!,
    "/v1/events/rotation": homeReplies()["/v1/events/rotation"]!,
    "/v1/events/ranked": rankedEvents,
    "/v1/statistics/patches": patches,
    ...resultEventReplies(id),
  };
}

/**
 * 결과형 이벤트의 통계가 묻는 것. 최신 패치 · 앞 패치 · 마스터+ 의 전투 수와 승률이 저마다 달라, 다른 조건끼리 빼면 어느 조건에도 없는 차이가 나온다.
 * 밴률은 마스터+ 에만 있다.
 */
export function resultEventReplies(id: number): Record<string, object> {
  const repliesOf = (tierRange: StatsTierRange, patch: number, totalBattleCount: number, ups: { event: number; overall: number }) => {
    const filter = { tierRange, patchDate: patches.content[patch]!.patchDate };
    const isRanked = tierRange === "RANKED_MASTERS_PLUS";
    const itemsOf = (items: { winRate: number; pickRate: number }[], up: number) => items.map((item) => ({ ...item, winRate: item.winRate + up, banRate: isRanked ? item.pickRate : null }));
    return {
      [`/v1/statistics/brawler/result${buildQuery({ eventId: id, ...filter })}`]: { totalBattleCount, items: itemsOf(eventResult.items, ups.event) },
      [`/v1/statistics/brawler/result${buildQuery(filter)}`]: { ...brawlerResult, items: itemsOf(brawlerResult.items, ups.overall) },
    };
  };
  return {
    ...repliesOf("TROPHY_1000_PLUS", 0, eventResult.totalBattleCount, { event: 0, overall: 0 }),
    ...repliesOf("TROPHY_1000_PLUS", 1, 184_207, { event: 0.02, overall: -0.01 }),
    ...repliesOf("RANKED_MASTERS_PLUS", 0, 61_530, { event: -0.03, overall: 0.01 }),
  };
}
