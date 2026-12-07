import type { BrawlerRarity } from "@/domains/brawler/dto";
import { ROLE_LABEL_KO, ROLE_META } from "@/domains/brawler/labels";
import type { Club } from "@/domains/club/model";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import { eventModeKey, type EventModeKey } from "@/domains/event/modeKey";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { StatsTier } from "@/domains/statistics/tier";
import type { Rarity } from "@/ds/components";
import { exactNameFirst, type BrawlerSearchRow, type GroupState, type SearchView } from "@/features/search/runSearch";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { normalizeTag } from "@/lib/tag";

/** `/search` 결과의 플레이어 · 클럽 첫 쪽(설계 5절). 더 보기도 이 수씩이다(무한 쿼리 `search(q, 20)`). */
export const SEARCH_PAGE_SIZE = 20;

/** h1(보드: 검색어가 있으면 `'콜트' 검색 결과`, 없으면 '통합 검색'). 1024 미만은 isg-sr. */
export function searchHeading(q: string): string {
  return q ? `'${q}' 검색 결과` : "통합 검색";
}

export interface PlayerSearchRowView {
  key: string;
  name: string;
  href: string;
  iconUrl: string | null;
  tag: string;
  /** 클럽 이름(데스크탑 클럽 열 · 1024 미만 작은 줄). 없으면 null('클럽 없음'). */
  club: string | null;
  /** 이번 시즌 경쟁전 랭크. 없으면 null(데스크탑 빈칸 '–'). */
  rank: { label: string; imageUrl: string } | null;
  trophies: string;
}

export function playerSearchRow(p: Player): PlayerSearchRowView {
  const tag = normalizeTag(p.tag);
  const rank = p.ranked?.current.rank ?? null;
  return {
    key: tag,
    name: p.name,
    href: routes.player(tag),
    iconUrl: p.iconImageUrl,
    tag,
    club: p.club?.name ?? null,
    rank: rank ? { label: rankedRankLabel(rank), imageUrl: rankedRankImagePath(rank) } : null,
    trophies: formatNumber(p.trophies),
  };
}

export interface ClubSearchRowView {
  key: string;
  name: string;
  href: string;
  badgeUrl: string | null;
  tag: string;
  /** 작은 줄 끝(말줄임되지 않는 쪽): '· 멤버 n/30'. */
  members: string;
  trophies: string;
}

export function clubSearchRow(c: Club): ClubSearchRowView {
  const tag = normalizeTag(c.tag);
  return {
    key: tag,
    name: c.name,
    href: routes.club(tag),
    badgeUrl: c.badgeImageUrl,
    tag,
    members: `· 멤버 ${c.members.length}/${CLUB_MAX_MEMBERS}`,
    trophies: formatNumber(c.trophies),
  };
}

// BrawlerAvatar README 의 희귀도 대응(화면마다 둔다, 중복 > 추상화)
const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

export interface BrawlerSearchRowView {
  key: string;
  name: string;
  href: string;
  rarity: Rarity;
  portraitUrl: string | null;
  /** 역할 이름: 화면에 쓰지 않고 아이콘의 alt · title 이다. */
  roleName: string;
  roleIconUrl: string;
  /** 1인 통계(트로피 1,000+ · 최신 패치)의 티어 · 승률. 통계 실패 · 표본 부족이면 null(그 칸만 빈다). */
  tier: StatsTier | null;
  winRate: string | null;
}

export function brawlerSearchRow({ brawler: b, tier, winRate }: BrawlerSearchRow): BrawlerSearchRowView {
  return {
    key: String(b.id),
    name: b.name,
    href: routes.brawler(b.id),
    rarity: RARITY[b.rarity],
    portraitUrl: b.portraitImageUrl,
    roleName: ROLE_LABEL_KO[b.role],
    roleIconUrl: `/assets/${ROLE_META[b.role].icon}`,
    tier,
    winRate: tier !== null && winRate !== null ? formatPercent(winRate) : null,
  };
}

export interface EventSearchRowView {
  key: string;
  /** 맵 이름(행 제목). */
  name: string;
  href: string;
  /** 작은 줄: 모드 이름. */
  modeName: string | null;
  modeIconUrl: string | null;
  /** ModeLabel 작은 칸의 모드 색(`data-mode`). 색을 정하지 않은 모드는 null(회색). */
  modeKey: EventModeKey | null;
}

export function eventSearchRow(e: BattleEvent): EventSearchRowView {
  return {
    key: String(e.id),
    name: e.mapName,
    href: routes.event(e.id),
    modeName: e.mode?.name ?? null,
    modeIconUrl: e.mode?.iconImageUrl ?? null,
    modeKey: eventModeKey(e.mode?.id),
  };
}

/**
 * 플레이어 · 클럽 더 보기(무한 쿼리 `search(q, 20)`)의 검색어: 서버가 첫 쪽을 부른 글자와 같아야 같은 키 · 같은 목록이다.
 * 이름 검색은 검색어, 태그 검색(`#…` · `#` 없는 태그 꼴)은 정규화한 태그.
 */
export function pagedQueryOf(view: SearchView): string {
  return view.mode === "name" ? view.query : (view.tag ?? view.query);
}

/** 그리는 플레이어 차례: 이름 검색은 이름이 꼭 맞는 플레이어를 맨 앞에(runSearch 와 같다), 태그 검색은 받은 순서. */
export function orderedPlayers(view: SearchView, players: Player[]): Player[] {
  return view.mode === "name" ? exactNameFirst(view.query)(players) : players;
}

export type SearchGroupKey = "brawlers" | "events" | "players" | "clubs";

function shows(state: GroupState<unknown>, loadable = false): boolean {
  if (state.status === "hidden") return false;
  if (state.status === "error") return true;
  return state.items.length > 0 || loadable;
}

/**
 * 보이는 묶음과 자리(보드 SearchDesktop: 본문 열 브롤러 → 이벤트 → 플레이어, 옆 열 클럽. 1024 미만은 이 차례로 쌓인다).
 * 결과가 없는 묶음은 숨기고(조사 1.3), 실패한 묶음은 그 묶음만 오류로 둔다. 태그 검색의 0건 묶음은 '불러오기' 줄이 있으면 둔다.
 */
export function visibleGroups(view: SearchView): { main: SearchGroupKey[]; side: SearchGroupKey[] } {
  const main: SearchGroupKey[] = [];
  if (shows(view.brawlers)) main.push("brawlers");
  if (shows(view.events)) main.push("events");
  if (shows(view.players, view.loadable.player)) main.push("players");
  return { main, side: shows(view.clubs, view.loadable.club) ? ["clubs"] : [] };
}
