import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { ClubResponse } from "@/domains/club/dto";
import { toClub } from "@/domains/club/model";
import type { BattleEventResponse } from "@/domains/event/dto";
import { toBattleEvent } from "@/domains/event/model";
import type { PlayerResponse } from "@/domains/player/dto";
import { toPlayer } from "@/domains/player/model";
import { runSearch, type GroupState, type SearchView } from "@/features/search/runSearch";
import type { RecentEntry } from "@/lib/recentEntry";
import { COLT } from "../../../tests/setup/replies";
import { previewGroups, recentGroup, waitingGroups } from "./panelGroups";

const PLAYER = { type: "player", key: "#2PQ9L8YV", name: "가", imageUrl: "https://cdn.test/player.png", sub: "#2PQ9L8YV" } as const;
const CLUB = { type: "club", key: "#8QJ2", name: "모임", imageUrl: null, sub: "#8QJ2" } as const;
const BRAWLER = { type: "brawler", key: "16000001", name: "콜트", imageUrl: null, sub: "대미지 딜러" } as const;
const EVENT = { type: "event", key: "15000053", name: "뜨거운 감자", imageUrl: "https://cdn.test/heist.webp", sub: "하이스트" } as const;
const ALL = [PLAYER, CLUB, BRAWLER, EVENT];

const rowsOf = (...entries: Omit<RecentEntry, "addedAt">[]) => recentGroup(entries.map((entry, i) => ({ ...entry, addedAt: 1_000 - i }))).rows;

test("이벤트는 맵 이름이 위이고 모드 이름이 아래다", () => {
  expect(rowsOf(EVENT)).toEqual([expect.objectContaining({ type: "event", name: "뜨거운 감자", sub: "하이스트", imageUrl: EVENT.imageUrl, label: "뜨거운 감자, 하이스트" })]);
});

test("작은 글이 없으면 이름만 읽는다", () => {
  expect(rowsOf({ ...EVENT, sub: null })[0]).toMatchObject({ sub: null, label: "뜨거운 감자" });
});

test("종류마다 그 상세로 간다", () => {
  expect(rowsOf(...ALL).map(({ href }) => href)).toEqual(["/players/%232PQ9L8YV", "/clubs/%238QJ2", "/brawlers/16000001", "/events/15000053"]);
});

test("고르면 저장한 값 그대로 다시 더한다", () => {
  expect(rowsOf(...ALL).map(({ recent }) => recent)).toEqual(ALL);
});

test("태그가 같은 플레이어와 클럽도 다른 줄이다", () => {
  const keys = rowsOf(PLAYER, { ...CLUB, key: PLAYER.key }).map(({ key }) => key);
  expect(new Set(keys).size).toBe(2);
});

const player = toPlayer(COLT.player as PlayerResponse);
const club = toClub(COLT.club as ClubResponse);
const brawler = toBrawler(COLT.brawler as BrawlerResponse);
const event = toBattleEvent(COLT.event as BattleEventResponse);

const ok = <T>(items: T[], hasMore = false): GroupState<T> => ({ status: "ok", items, hasMore });
const HIDDEN = { status: "hidden" } as const;
/** 이름으로 찾아 넷 다 0건. */
const NONE: SearchView = {
  query: "콜트",
  mode: "name",
  tag: null,
  players: ok([]),
  clubs: ok([]),
  brawlers: ok([]),
  events: ok([]),
  loadable: { player: false, club: false },
  empty: true,
};
/** 태그로 찾아 둘 다 0건. */
const NO_TAG: SearchView = { ...NONE, query: "#2pq9l8yv", mode: "tag", tag: "#2PQ9L8YV", brawlers: HIDDEN, events: HIDDEN, loadable: { player: true, club: true }, empty: false };

test("플레이어부터 이벤트까지의 차례이고 0건도 머리를 둔다", () => {
  const events = Array.from({ length: 7 }, (_, i) => ({ ...event, id: i }));
  expect(previewGroups({ ...NONE, events: ok(events) }).map(({ rows, ...group }) => ({ ...group, rows: rows.length }))).toEqual([
    { key: "players", title: "플레이어", count: "0명", empty: "'콜트'가 들어간 플레이어가 없어요", rows: 0 },
    { key: "clubs", title: "클럽", count: "0개", empty: "'콜트'가 들어간 클럽이 없어요", rows: 0 },
    { key: "brawlers", title: "브롤러", count: "0개", empty: "'콜트'가 들어간 브롤러가 없어요", rows: 0 },
    // 받은 것은 일곱이고 줄은 다섯까지다
    { key: "events", title: "이벤트", count: "7개", empty: "'콜트'가 들어간 이벤트가 없어요", rows: 5 },
  ]);
});

test("플레이어의 작은 글은 태그와 랭크뿐이다", () => {
  const unranked = { ...player, tag: "#2Q8YLJ0RP", ranked: null };
  const [players, clubs] = previewGroups({ ...NONE, players: ok([player, unranked]), clubs: ok([club]) });
  expect(players!.rows).toEqual([
    {
      key: "player:#VP2GQ0LYC",
      type: "player",
      href: "/players/%23VP2GQ0LYC",
      name: "콜트장인",
      sub: "#VP2GQ0LYC · 마스터 II",
      imageUrl: player.iconImageUrl,
      highlight: { name: "콜트", sub: "" },
      label: "콜트장인, #VP2GQ0LYC, 마스터 II, 브롤 연구소, 트로피 42,096",
      end: { type: "trophies", text: "42,096" },
      recent: { type: "player", key: "#VP2GQ0LYC", name: "콜트장인", imageUrl: player.iconImageUrl, sub: "#VP2GQ0LYC" },
      found: { type: "player", value: player },
    },
    expect.objectContaining({ sub: "#2Q8YLJ0RP" }),
  ]);
  expect(clubs!.rows).toEqual([
    expect.objectContaining({ key: "club:#2PQ9L8YV", type: "club", href: "/clubs/%232PQ9L8YV", sub: "#2PQ9L8YV · 멤버 27/30", end: { type: "trophies", text: "812,440" }, found: { type: "club", value: club } }),
  ]);
});

test("브롤러 · 최근 검색의 줄은 상세의 앞 값을 주지 않는다", () => {
  const groups = previewGroups({ ...NONE, brawlers: ok([{ brawler, tier: null, winRate: null }]) });
  const rows = [...groups.flatMap(({ rows }) => rows), ...rowsOf(...ALL)];
  expect(rows).toHaveLength(5);
  for (const row of rows) expect(row).not.toHaveProperty("found");
});

test("티어가 없는 브롤러는 끝이 빈다", () => {
  const found = [{ brawler, tier: "S" as const, winRate: 0.558 }, { brawler: { ...brawler, id: 2 }, tier: null, winRate: null }];
  const rows = previewGroups({ ...NONE, brawlers: ok(found) })[2]!.rows;
  expect(rows.map(({ end }) => end)).toEqual([{ type: "tier", tier: "S", winRate: "55.8%" }, undefined]);
  expect(rows[0]).toMatchObject({ type: "brawler", href: "/brawlers/16000001", name: "콜트", sub: "대미지 딜러", rarity: "rare", label: "콜트, 대미지 딜러, 티어 S, 승률 55.8%" });
});

test("이벤트의 작은 글과 그림은 모드의 것이고, 모드를 모르면 빈다", () => {
  const rows = previewGroups({ ...NONE, events: ok([event, { ...event, id: 2, mode: null }]) })[3]!.rows;
  expect(rows[0]).toMatchObject({ type: "event", href: "/events/15000053", name: "콜트 금고", sub: "하이스트", imageUrl: event.mode!.iconImageUrl, label: "콜트 금고, 하이스트", found: { type: "event", value: event } });
  expect(rows[1]).toMatchObject({ sub: null, imageUrl: null, label: "콜트 금고" });
  expect(rows.map(({ end }) => end)).toEqual([undefined, undefined]);
});

test("다음 쪽이 있거나 태그 검색이면 수를 적지 않는다", () => {
  const counts = (view: SearchView) => previewGroups(view).map(({ count }) => count);
  expect(counts({ ...NONE, players: ok([player]), clubs: ok([club]) })).toEqual(["1명", "1개", "0개", "0개"]);
  expect(counts({ ...NONE, players: ok([player], true), clubs: ok([club], true) })).toEqual([undefined, undefined, "0개", "0개"]);
  expect(counts({ ...NO_TAG, players: ok([player]), clubs: ok([club]) })).toEqual([undefined, undefined]);
});

test("실패한 묶음만 실패를 적는다", () => {
  const groups = previewGroups({ ...NONE, players: ok([player]), clubs: { status: "error" } });
  expect(groups[1]).toEqual({ key: "clubs", title: "클럽", empty: "클럽을 불러오지 못했어요", rows: [] });
  expect(groups.map(({ rows }) => rows.length)).toEqual([1, 0, 0, 0]);
  expect(groups[2]!.empty).toBe("'콜트'가 들어간 브롤러가 없어요");
});

test("없는 쪽은 불러오기이고 최근 검색에 더할 값이 없다", () => {
  expect(previewGroups(NO_TAG).map(({ rows }) => rows)).toEqual([
    [{ key: "load:player", type: "player", href: "/players/%232PQ9L8YV", name: "#2PQ9L8YV", sub: null, imageUrl: null, label: "#2PQ9L8YV 플레이어 불러오기", end: { type: "load" }, recent: null }],
    [{ key: "load:club", type: "club", href: "/clubs/%232PQ9L8YV", name: "#2PQ9L8YV", sub: null, imageUrl: null, label: "#2PQ9L8YV 클럽 불러오기", end: { type: "load" }, recent: null }],
  ]);
  const [players, clubs] = previewGroups({ ...NO_TAG, clubs: ok([club]), loadable: { player: true, club: false } });
  expect(players!.rows.map(({ end }) => end)).toEqual([{ type: "load" }]);
  expect(clubs!.rows.map(({ name }) => name)).toEqual(["콜트 연구회"]);
});

test("태그로 찾으면 `#` 없이 적었어도 작은 글의 태그가 굵다", () => {
  for (const mode of ["tag", "bareTag"] as const) {
    const [players, clubs] = previewGroups({ ...NO_TAG, mode, players: ok([player]), clubs: ok([club]) });
    expect([...players!.rows, ...clubs!.rows].map(({ highlight }) => highlight)).toEqual(Array(2).fill({ name: "", sub: "#2PQ9L8YV" }));
  }
});

test("태그 꼴이 아닌 `#O0` 은 불러오기 없이 없다고 적는다", async () => {
  const none = async () => ({ items: [], hasNext: false });
  const view = await runSearch("#O0", { players: none, clubs: none, brawlers: async () => [], events: async () => [], brawlerStats: async () => [] }, 5);
  expect(previewGroups(view)).toEqual([
    { key: "players", title: "플레이어", empty: "'#O0'이 들어간 플레이어가 없어요", rows: [] },
    { key: "clubs", title: "클럽", empty: "'#O0'이 들어간 클럽이 없어요", rows: [] },
  ]);
});

test("`#` 으로 시작하면 기다리는 묶음도 둘이다", () => {
  const titles = (query: string) => waitingGroups(query).map(({ title }) => title);
  expect(titles("콜")).toEqual(["플레이어", "클럽", "브롤러", "이벤트"]);
  expect(titles("#")).toEqual(["플레이어", "클럽"]);
  expect(waitingGroups("콜").flatMap(({ rows }) => rows)).toEqual([]);
});
