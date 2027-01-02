import type { Brawler } from "@/domains/brawler/model";
import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import { isTagQuery, isValidTag, looksLikeBareTag, normalizeTag } from "@/lib/tag";

/** 검색 넷 + 브롤러 행에 이을 1인 통계. 서버(/search)와 클라이언트(드롭다운)가 각자 만든다. */
export interface SearchFetchers {
  players(q: string, limit: number): Promise<{ items: Player[]; hasNext: boolean }>;
  clubs(q: string, limit: number): Promise<{ items: Club[]; hasNext: boolean }>;
  brawlers(q: string): Promise<Brawler[]>;
  events(q: string): Promise<BattleEvent[]>;
  /** 트로피 1,000+ · 최신 패치 · 전체 이벤트 */
  brawlerStats(): Promise<BrawlerResultStatsItem[]>;
}

export type GroupState<T> = { status: "ok"; items: T[]; hasMore: boolean } | { status: "error" } | { status: "hidden" };

export interface BrawlerSearchRow {
  brawler: Brawler;
  /** 통계가 없거나 실패했거나 표본 부족(tier == null)이면 null */
  tier: StatsTier | null;
  /** tier 가 null 이면 함께 null(표본 부족의 승률은 보이지 않는다) */
  winRate: number | null;
}

export interface SearchView {
  /** 앞뒤 공백을 뺀 검색어 */
  query: string;
  /** name: 이름 검색 · tag: `#` 로 시작 · bareTag: `#` 없는 태그 꼴이 넷 모두 0건이라 `#` 를 붙여 다시 찾음 */
  mode: "name" | "tag" | "bareTag";
  /** tag · bareTag 의 정규화한 태그("#ABC"), name 은 null */
  tag: string | null;
  players: GroupState<Player>;
  clubs: GroupState<Club>;
  brawlers: GroupState<BrawlerSearchRow>;
  events: GroupState<BattleEvent>;
  /** 결과가 없는 쪽의 '불러오기 ›' 줄(그 종류의 상세로). 실패한 묶음 · 게임 태그 문자 밖이면 false */
  loadable: { player: boolean; club: boolean };
  /** 보이는 묶음이 모두 0건이고 불러오기 · 오류도 없다 */
  empty: boolean;
}

const HIDDEN = { status: "hidden" } as const;

type Page<T> = { items: T[]; hasNext: boolean };

function pageGroup<T>(r: PromiseSettledResult<Page<T>>, order?: (items: T[]) => T[]): GroupState<T> {
  if (r.status === "rejected") return { status: "error" };
  return { status: "ok", items: order ? order(r.value.items) : r.value.items, hasMore: r.value.hasNext };
}

function listGroup<T>(r: PromiseSettledResult<T[]>): GroupState<T> {
  if (r.status === "rejected") return { status: "error" };
  return { status: "ok", items: r.value, hasMore: false };
}

const isOkEmpty = (g: GroupState<unknown>) => g.status === "ok" && g.items.length === 0;

/**
 * 이름이 꼭 맞는(앞뒤 공백 · 대소문자 무시) 플레이어를 맨 앞에, 나머지는 받은 순서 그대로.
 * 한 번 더 걸어도 같다(`/search` 의 더 보기 목록이 다시 받아 순서가 바뀌어도 같은 차례로 그린다).
 */
export function exactNameFirst(query: string) {
  const target = query.toLowerCase();
  return (players: Player[]) => {
    const exact = players.filter((p) => p.name.trim().toLowerCase() === target);
    return exact.length === 0 ? players : [...exact, ...players.filter((p) => !exact.includes(p))];
  };
}

function joinStats(brawlers: Brawler[], stats: BrawlerResultStatsItem[] | null): BrawlerSearchRow[] {
  const byId = new Map<number, BrawlerResultStatsItem>();
  for (const s of stats ?? []) if (s.brawler) byId.set(s.brawler.id, s);
  return brawlers.map((brawler) => {
    const s = byId.get(brawler.id);
    const tier = s?.tier ?? null;
    return { brawler, tier, winRate: s && tier !== null ? s.winRate : null };
  });
}

async function tagSearch(query: string, mode: "tag" | "bareTag", f: SearchFetchers, limit: number): Promise<SearchView> {
  const tag = normalizeTag(query);
  const [p, c] = await Promise.allSettled([f.players(tag, limit), f.clubs(tag, limit)]);
  const players = pageGroup(p);
  const clubs = pageGroup(c);
  const valid = isValidTag(tag);
  const loadable = { player: valid && isOkEmpty(players), club: valid && isOkEmpty(clubs) };
  return {
    query,
    mode,
    tag,
    players,
    clubs,
    brawlers: HIDDEN,
    events: HIDDEN,
    loadable,
    empty: isOkEmpty(players) && isOkEmpty(clubs) && !loadable.player && !loadable.club,
  };
}

/**
 * 통합 검색(백엔드 없이, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): 넷을 `allSettled` 로 불러 한 묶음이 실패해도 나머지를 보인다.
 * - `#` 로 시작하면 태그 검색: 플레이어 · 클럽만 부르고 브롤러 · 이벤트는 숨긴다.
 * - `#` 없는 검색어가 넷 모두 성공 · 0건이고 태그 꼴(3자 이상 게임 태그 문자)이면 `#` 를 붙여 플레이어 · 클럽을 다시 찾는다.
 * - `limit` 은 플레이어 · 클럽 요청에만 쓴다. 브롤러 · 이벤트는 받은 목록 그대로(자르기는 그리는 쪽).
 * - 1인 통계는 브롤러가 한 명 이상일 때만 부르고, 실패해도 브롤러 묶음은 그대로(티어 · 승률 칸만 빈다).
 */
export async function runSearch(q: string, f: SearchFetchers, limit: number): Promise<SearchView> {
  const query = q.trim();
  if (isTagQuery(query)) return tagSearch(query, "tag", f, limit);

  const [p, c, b, e] = await Promise.allSettled([
    f.players(query, limit),
    f.clubs(query, limit),
    f.brawlers(query),
    f.events(query),
  ]);
  const players = pageGroup(p, exactNameFirst(query));
  const clubs = pageGroup(c);
  const events = listGroup(e);

  const groups = [players, clubs, listGroup(b), events];
  if (groups.every(isOkEmpty) && looksLikeBareTag(query)) return tagSearch(query, "bareTag", f, limit);

  const stats =
    b.status === "fulfilled" && b.value.length > 0
      ? await f.brawlerStats().then(
          (items) => items,
          () => null,
        )
      : null;
  const brawlers: GroupState<BrawlerSearchRow> =
    b.status === "rejected" ? { status: "error" } : { status: "ok", items: joinStats(b.value, stats), hasMore: false };

  return {
    query,
    mode: "name",
    tag: null,
    players,
    clubs,
    brawlers,
    events,
    loadable: { player: false, club: false },
    empty: groups.every(isOkEmpty),
  };
}
