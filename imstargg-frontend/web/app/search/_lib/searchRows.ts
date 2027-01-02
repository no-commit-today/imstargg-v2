import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { SearchGroupKey } from "@/features/search/groupText";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { Club } from "@/domains/club/model";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { rankedRankImagePath, rankedRankLabel } from "@/domains/enums/rankedRank";
import type { EventModeKey } from "@/domains/event/modeKey";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { StatsTier } from "@/domains/statistics/tier";
import type { Rarity } from "@/ds/components";
import type { BrawlerSearchRow, SearchView } from "@/features/search/runSearch";
import { visibleSearchGroups } from "@/features/search/searchView";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { normalizeTag } from "@/lib/tag";

/** `/search` 결과의 플레이어 · 클럽 첫 쪽(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). 더 보기도 이 수씩이다(무한 쿼리 `search(q, 20)`). */
export const SEARCH_PAGE_SIZE = 20;

/** h1(보드: 검색어가 있으면 `'콜트' 검색 결과`, 없으면 '통합 검색'). 744 미만은 isg-sr. */
export function searchHeading(q: string): string {
  return q ? `'${q}' 검색 결과` : "통합 검색";
}

export interface PlayerSearchRowView {
  key: string;
  name: string;
  href: string;
  iconUrl: string | null;
  tag: string;
  /** 클럽 이름(데스크탑 클럽 열 · 744 미만 작은 줄). 없으면 null('클럽 없음'). */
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

export interface BrawlerSearchRowView {
  key: string;
  name: string;
  href: string;
  rarity: Rarity | null;
  portraitUrl: string | null;
  /** 역할 이름: 화면에 쓰지 않고 아이콘의 alt · title 이다. */
  roleName: string;
  roleIconUrl: string | null;
  /** 1인 통계(트로피 1,000+ · 최신 패치)의 티어 · 승률. 통계 실패 · 표본 부족이면 null(그 칸만 빈다). */
  tier: StatsTier | null;
  winRate: string | null;
}

export function brawlerSearchRow({ brawler: b, tier, winRate }: BrawlerSearchRow): BrawlerSearchRowView {
  return {
    key: String(b.id),
    name: b.name,
    href: routes.brawler(b.id),
    rarity: brawlerRarityKey(b.rarity),
    portraitUrl: b.portraitImageUrl,
    roleName: roleLabel(b.role),
    roleIconUrl: roleIconUrl(b.role),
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
    modeKey: e.mode?.colorKey ?? null,
  };
}

/**
 * 보이는 묶음의 자리(보드 SearchDesktop: 본문 열 브롤러 → 이벤트 → 플레이어, 옆 열 클럽). 744 미만은 본문 · 옆 차례로 쌓여
 * `visibleSearchGroups` 의 차례가 된다.
 */
export function visibleGroups(view: SearchView): { main: SearchGroupKey[]; side: SearchGroupKey[] } {
  const keys = visibleSearchGroups(view);
  return { main: keys.filter((key) => key !== "clubs"), side: keys.filter((key) => key === "clubs") };
}
