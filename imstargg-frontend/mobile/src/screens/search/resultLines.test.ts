import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { ClubResponse } from "@/domains/club/dto";
import { toClub } from "@/domains/club/model";
import type { BattleEventResponse } from "@/domains/event/dto";
import { toBattleEvent } from "@/domains/event/model";
import type { PlayerResponse } from "@/domains/player/dto";
import { toPlayer } from "@/domains/player/model";
import type { GroupState, SearchView } from "@/features/search/runSearch";
import { COLT } from "../../../tests/setup/replies";
import { lastRowKeyOf, linkOf, readerKeyOf, resultLines, type SearchLine } from "./resultLines";
import type { MoreState } from "./useFoundPages";

const player = toPlayer(COLT.player as PlayerResponse);
const club = toClub(COLT.club as ClubResponse);
const row = { brawler: toBrawler(COLT.brawler as BrawlerResponse), tier: "S", winRate: 0.558 } as const;
const event = toBattleEvent(COLT.event as BattleEventResponse);

const ok = <T>(...items: T[]): GroupState<T> => ({ status: "ok", items, hasMore: false });
const ERROR = { status: "error" } as const;
const HIDDEN = { status: "hidden" } as const;
const FOUND: SearchView = {
  query: "콜트",
  mode: "name",
  tag: null,
  players: ok(player),
  clubs: ok(club),
  brawlers: ok(row),
  events: ok(event),
  loadable: { player: false, club: false },
  empty: false,
};
const BY_TAG: SearchView = { ...FOUND, query: "#2pq9l8yv", mode: "tag", tag: "#2PQ9L8YV", brawlers: HIDDEN, events: HIDDEN };

/** 줄의 종류. 머리는 묶음과 표를 함께 적는다. */
const outline = (view: SearchView) => resultLines(view).map((line) => (line.type === "head" ? `${line.group} ${line.table}` : line.type));
const namesOf = (lines: SearchLine[]) => lines.flatMap((line) => (line.type === "player" ? [line.player.name] : []));

test("브롤러 · 이벤트 · 플레이어 · 클럽의 차례이고 0건인 묶음은 없다", () => {
  expect(outline(FOUND)).toEqual(["brawlers rows", "brawler", "events rows", "event", "players rows", "player", "clubs rows", "club"]);
  expect(outline({ ...FOUND, brawlers: ok(), clubs: ok() })).toEqual(["events rows", "event", "players rows", "player"]);
  expect(outline({ ...FOUND, brawlers: ok(), events: ok(), players: ok(), clubs: ok(), empty: true })).toEqual([]);
});

test("첫 묶음의 머리만 `first` 다", () => {
  const firsts = (view: SearchView) => resultLines(view).flatMap((line) => (line.type === "head" ? [line.first] : []));
  expect(firsts(FOUND)).toEqual([true, false, false, false]);
  expect(firsts({ ...FOUND, brawlers: ok() })).toEqual([true, false, false]);
});

test("실패한 묶음은 머리와 실패뿐이다", () => {
  expect(outline({ ...FOUND, brawlers: ERROR, clubs: ERROR })).toEqual(["brawlers null", "error", "events rows", "event", "players rows", "player", "clubs null", "error"]);
  expect(resultLines({ ...FOUND, clubs: ERROR }).at(-1)).toEqual({ type: "error", key: "error:clubs", group: "clubs", last: true });
});

test("없는 쪽은 불러오기 한 줄이다", () => {
  expect(outline({ ...BY_TAG, players: ok(), loadable: { player: true, club: false } })).toEqual(["players load", "load", "clubs rows", "club"]);
  const both = resultLines({ ...BY_TAG, players: ok(), clubs: ok(), loadable: { player: true, club: true } });
  expect(both.filter(({ type }) => type === "load")).toEqual([
    { type: "load", key: "load:player", target: "player", tag: "#2PQ9L8YV", last: true },
    { type: "load", key: "load:club", target: "club", tag: "#2PQ9L8YV", last: true },
  ]);
});

test("이름이 꼭 맞는 플레이어가 맨 앞이다", () => {
  const players = ok(player, { ...player, tag: "#2Q8YLJ0RP", name: "콜트러버" }, { ...player, tag: "#Y2R8QPL9C", name: " 콜트 " });
  expect(namesOf(resultLines({ ...FOUND, players }))).toEqual([" 콜트 ", "콜트장인", "콜트러버"]);
  // 태그로 찾은 것은 받은 차례다
  expect(namesOf(resultLines({ ...BY_TAG, players }))).toEqual(["콜트장인", "콜트러버", " 콜트 "]);
});

test("묶음의 마지막 줄만 `last` 다", () => {
  const view = { ...FOUND, brawlers: ok(row, { ...row, brawler: { ...row.brawler, id: 2 } }), clubs: ERROR };
  expect(resultLines(view).map(({ last = false }) => last)).toEqual([false, false, true, false, true, false, true, false, true]);
});

const pages = { players: { items: [player], more: null }, clubs: { items: [club], more: null } };
const second = { ...player, tag: "#2Q8YLJ0RP", name: "콜트러버" };

test("더 보기가 있으면 그 줄이 카드의 끝이다", () => {
  const lines = resultLines(FOUND, { ...pages, players: { items: [player, second], more: "failed" } });
  expect(lines.slice(5)).toEqual([
    { type: "player", key: "player:#VP2GQ0LYC", player },
    { type: "player", key: "player:#2Q8YLJ0RP", player: second },
    { type: "more", key: "more:players", group: "players", state: "failed", last: true },
    expect.objectContaining({ type: "head", group: "clubs" }),
    { type: "club", key: "club:#2PQ9L8YV", club, last: true },
  ]);
  expect(resultLines(FOUND, { ...pages, clubs: { ...pages.clubs, more: "ready" } }).at(-1)).toEqual({ type: "more", key: "more:clubs", group: "clubs", state: "ready", last: true });
  // 줄이 없는 묶음에는 없다
  expect(outline({ ...FOUND, clubs: ERROR }).at(-1)).toBe("error");
});

test("더 받은 뒤에도 이름이 꼭 맞는 플레이어가 맨 앞이다", () => {
  const exact = { ...player, tag: "#Y2R8QPL9C", name: "콜트" };
  const lines = resultLines(FOUND, { ...pages, players: { items: [player, second, exact], more: null } });
  expect(namesOf(lines)).toEqual(["콜트", "콜트장인", "콜트러버"]);
  expect(lines.filter(({ type }) => type === "player").map(({ last = false }) => last)).toEqual([false, false, true]);
});

test("더 보기 뒤에 읽을 줄은 앞의 끝 줄 다음 줄이고, 실패하면 다시 시도의 줄이다", () => {
  const linesOf = (items: (typeof player)[], more: MoreState | null) => resultLines(FOUND, { ...pages, players: { items, more } });
  const exact = { ...player, tag: "#Y2R8QPL9C", name: "콜트" };
  const after = lastRowKeyOf(linesOf([player], "ready"), "players")!;
  expect(after).toBe("player:#VP2GQ0LYC");
  expect(readerKeyOf(linesOf([player, second], null), { group: "players", after })).toBe("player:#2Q8YLJ0RP");
  // 이름이 꼭 맞는 사람은 맨 앞으로 가므로 새로 붙은 첫 줄이 아니다
  expect(readerKeyOf(linesOf([player, exact, second], null), { group: "players", after })).toBe("player:#2Q8YLJ0RP");
  // 모두 앞으로 갔으면 이어 누를 버튼이고, 버튼도 없으면 옮기지 않는다
  expect(readerKeyOf(linesOf([player, exact], "ready"), { group: "players", after })).toBe("more:players");
  expect(readerKeyOf(linesOf([player, exact], null), { group: "players", after })).toBeUndefined();
  // 아직 그려지지 않았거나, 다시 받다 끊겼을 뿐이면 없다
  expect(readerKeyOf(linesOf([player], "busy"), { group: "players", after })).toBeUndefined();
  expect(readerKeyOf(linesOf([player], "busy"), { group: "players", after: null })).toBeUndefined();
  expect(readerKeyOf(linesOf([second], null), { group: "players", after })).toBeUndefined();
  expect(readerKeyOf(linesOf([player], "failed"), { group: "players", after: null })).toBe("more:players");
  expect(readerKeyOf(linesOf([player], "failed"), { group: "clubs", after: null })).toBeUndefined();
});

test("줄의 키는 저마다 다르고 다시 셈해도 같다", () => {
  const keys = resultLines({ ...FOUND, players: ok({ ...player, tag: club.tag }) }).map(({ key }) => key);
  expect(new Set(keys).size).toBe(keys.length);
  expect(resultLines({ ...FOUND, players: ok({ ...player, tag: club.tag }) }).map(({ key }) => key)).toEqual(keys);
});

test("고른 줄은 그 상세로 가고, 불러오기만 최근 검색에 더할 값이 없다", () => {
  const links = [...resultLines(FOUND), ...resultLines({ ...BY_TAG, players: ok(), clubs: ok(), loadable: { player: true, club: true } })].flatMap(
    (line) => linkOf(line) ?? [],
  );
  expect(links.map(({ href, recent }) => [href, recent && `${recent.type} ${recent.key} ${recent.name}`])).toEqual([
    ["/brawlers/16000001", "brawler 16000001 콜트"],
    ["/events/15000053", "event 15000053 콜트 금고"],
    ["/players/%23VP2GQ0LYC", "player #VP2GQ0LYC 콜트장인"],
    ["/clubs/%232PQ9L8YV", "club #2PQ9L8YV 콜트 연구회"],
    ["/players/%232PQ9L8YV", null],
    ["/clubs/%232PQ9L8YV", null],
  ]);
});

test("찾은 이벤트 · 플레이어 · 클럽의 줄만 상세의 앞 값을 준다", () => {
  const load = resultLines({ ...BY_TAG, players: ok(), loadable: { player: true, club: false } });
  expect([...resultLines(FOUND), ...load].flatMap((line) => linkOf(line) ?? []).map(({ found }) => found)).toEqual([
    undefined,
    { type: "event", value: event },
    { type: "player", value: player },
    { type: "club", value: club },
    undefined,
    { type: "club", value: club },
  ]);
});
