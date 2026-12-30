import { roleLabel } from "@/domains/brawler/labels";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import type { Club } from "@/domains/club/model";
import { rankedRankLabel } from "@/domains/enums/rankedRank";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { StatsTier } from "@/domains/statistics/tier";
import { SEARCH_GROUP_LABEL, searchGroupEmptyText, searchGroupFailedText, type SearchGroupKey } from "@/features/search/groupText";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import type { BrawlerSearchRow, GroupState, SearchView } from "@/features/search/runSearch";
import { formatNumber, formatPercent } from "@/lib/format";
import type { RecentEntry, RecentType } from "@/lib/recentEntry";
import { routes } from "@/lib/routes";
import { isTagQuery, normalizeTag } from "@/lib/tag";
import type { Rarity } from "~/ds/BrawlerAvatar";
import { PREVIEW_LIMIT } from "~/queries/search";
import { brawlerLabel, clubLabel, eventLabel, loadLabel, playerLabel } from "./rowText";
import type { FoundProfile } from "./seedProfile";

/** 칸 아래 목록의 한 줄. */
export interface PanelRow {
  key: string;
  type: RecentType;
  href: string;
  name: string;
  /** 이름 아래의 작은 글. */
  sub: string | null;
  imageUrl: string | null;
  /** 브롤러 초상의 바탕. 저장한 값에는 없다. */
  rarity?: Rarity | null;
  /** 이름과 작은 글에서 굵게 할 글. 비면 굵게 하지 않는다. */
  highlight?: { name: string; sub: string };
  /** 줄의 오른쪽 끝. */
  end?: { type: "trophies"; text: string } | { type: "tier"; tier: StatsTier; winRate: string } | { type: "load" };
  /** 줄 전체가 읽히는 한 문장. */
  label: string;
  /** 고르면 최근 검색에 더할 값. 더하지 않는 줄은 null 이다. */
  recent: RecentInput | null;
  /** 찾은 플레이어 · 클럽 · 이벤트. 고르면 상세의 앞 값이 된다. */
  found?: FoundProfile;
}

export interface PanelGroup {
  key: SearchGroupKey | "recents";
  title: string;
  /** 제목 옆의 수. 정확히 알 때만 적는다. */
  count?: string;
  /** 줄이 없을 때의 글. */
  empty: string;
  rows: readonly PanelRow[];
}

/** 종류마다의 상세. */
export const HREF: Record<RecentType, (key: string) => string> = {
  player: routes.player,
  club: routes.club,
  brawler: routes.brawler,
  event: routes.event,
};

function recentRow({ type, key, name, imageUrl, sub }: RecentEntry): PanelRow {
  return {
    // 플레이어와 클럽은 태그가 같을 수 있다
    key: `${type}:${key}`,
    type,
    href: HREF[type](key),
    name,
    sub,
    imageUrl,
    label: sub ? `${name}, ${sub}` : name,
    recent: { type, key, name, imageUrl, sub },
  };
}

/** 최근 검색의 묶음. */
export const recentGroup = (entries: readonly RecentEntry[]): PanelGroup => ({
  key: "recents",
  title: "최근 검색",
  empty: "최근 검색이 없어요",
  rows: entries.map(recentRow),
});

type Highlight = PanelRow["highlight"];

function playerRow(player: Player, highlight: Highlight): PanelRow {
  const tag = normalizeTag(player.tag);
  const rank = player.ranked?.current.rank;
  return {
    key: `player:${tag}`,
    type: "player",
    href: routes.player(tag),
    name: player.name,
    sub: rank ? `${tag} · ${rankedRankLabel(rank)}` : tag,
    imageUrl: player.iconImageUrl,
    highlight,
    end: { type: "trophies", text: formatNumber(player.trophies) },
    label: playerLabel(player),
    recent: recentOf.player(player),
    found: { type: "player", value: player },
  };
}

function clubRow(club: Club, highlight: Highlight): PanelRow {
  const tag = normalizeTag(club.tag);
  return {
    key: `club:${tag}`,
    type: "club",
    href: routes.club(tag),
    name: club.name,
    sub: `${tag} · 멤버 ${club.members.length}/${CLUB_MAX_MEMBERS}`,
    imageUrl: club.badgeImageUrl,
    highlight,
    end: { type: "trophies", text: formatNumber(club.trophies) },
    label: clubLabel(club),
    recent: recentOf.club(club),
    found: { type: "club", value: club },
  };
}

function brawlerRow(row: BrawlerSearchRow, highlight: Highlight): PanelRow {
  const { brawler, tier, winRate } = row;
  return {
    key: `brawler:${brawler.id}`,
    type: "brawler",
    href: routes.brawler(brawler.id),
    name: brawler.name,
    sub: roleLabel(brawler.role),
    imageUrl: brawler.portraitImageUrl,
    rarity: brawlerRarityKey(brawler.rarity),
    highlight,
    end: tier !== null && winRate !== null ? { type: "tier", tier, winRate: formatPercent(winRate) } : undefined,
    label: brawlerLabel(row),
    recent: recentOf.brawler(brawler),
  };
}

const eventRow = (event: BattleEvent, highlight: Highlight): PanelRow => ({
  key: `event:${event.id}`,
  type: "event",
  href: routes.event(event.id),
  name: event.mapName,
  sub: event.mode?.name ?? null,
  imageUrl: event.mode?.iconImageUrl ?? null,
  highlight,
  label: eventLabel(event),
  recent: recentOf.event(event),
  found: { type: "event", value: event },
});

/** 아직 모으지 않은 태그. 이름을 몰라 최근 검색에 더하지 않는다. */
const loadRow = (type: "player" | "club", tag: string): PanelRow => ({
  key: `load:${type}`,
  type,
  href: HREF[type](tag),
  name: tag,
  sub: null,
  imageUrl: null,
  end: { type: "load" },
  label: loadLabel(type, tag),
  recent: null,
});

type GroupOptions<T> = {
  /** 수를 세는 말. */
  unit: "명" | "개";
  toRow: (item: T, highlight: Highlight) => PanelRow;
  /** 0건일 때 글 대신 두는 줄. */
  instead?: PanelRow[];
};

function previewGroup<T>({ query, tag }: SearchView, key: SearchGroupKey, state: GroupState<T>, { unit, toRow, instead = [] }: GroupOptions<T>): PanelGroup[] {
  if (state.status === "hidden") return [];
  const title = SEARCH_GROUP_LABEL[key];
  if (state.status === "error") return [{ key, title, empty: searchGroupFailedText(key), rows: [] }];
  const { items, hasMore } = state;
  const highlight = tag === null ? { name: query, sub: "" } : { name: "", sub: tag };
  return [
    {
      key,
      title,
      count: tag === null && !hasMore ? `${items.length}${unit}` : undefined,
      empty: searchGroupEmptyText(key, query),
      rows: items.length > 0 ? items.slice(0, PREVIEW_LIMIT).map((item) => toRow(item, highlight)) : instead,
    },
  ];
}

/** 적는 동안의 묶음. 플레이어부터의 차례이고 0건이어도 머리를 둔다. 결과 화면의 차례와 다르다. */
export function previewGroups(view: SearchView): PanelGroup[] {
  const { tag, loadable } = view;
  const load = (type: "player" | "club") => (tag !== null && loadable[type] ? [loadRow(type, tag)] : []);
  return [
    ...previewGroup(view, "players", view.players, { unit: "명", toRow: playerRow, instead: load("player") }),
    ...previewGroup(view, "clubs", view.clubs, { unit: "개", toRow: clubRow, instead: load("club") }),
    ...previewGroup(view, "brawlers", view.brawlers, { unit: "개", toRow: brawlerRow }),
    ...previewGroup(view, "events", view.events, { unit: "개", toRow: eventRow }),
  ];
}

/** 답을 기다리는 동안의 묶음. 줄 없이 머리만이다. */
export function waitingGroups(query: string): PanelGroup[] {
  const keys: SearchGroupKey[] = isTagQuery(query) ? ["players", "clubs"] : ["players", "clubs", "brawlers", "events"];
  return keys.map((key) => ({ key, title: SEARCH_GROUP_LABEL[key], empty: "", rows: [] }));
}
