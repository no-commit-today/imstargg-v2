import type { ReactNode } from "react";
import { Shield, Trophy, User } from "lucide-react";
import {
  BrawlerAvatar,
  GameImage,
  Highlight,
  SearchDropdownGo,
  TierBadge,
  type SearchDropdownGroup,
  type SearchDropdownItem,
} from "@/ds/components";
import { roleLabel } from "@/domains/brawler/labels";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { Club } from "@/domains/club/model";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { rankedRankLabel } from "@/domains/enums/rankedRank";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import { formatNumber, formatPercent } from "@/lib/format";
import { hasFinalConsonant } from "@/lib/korean";
import { routes } from "@/lib/routes";
import { isTagQuery, normalizeTag } from "@/lib/tag";
import type { RecentEntry, RecentType } from "@/web/recentSearchStorage";
import { SEARCH_GROUP_LABEL, searchGroupFailedText, type SearchGroupKey } from "./groupText";
import { recentOf, type RecentInput } from "./recentOf";
import type { BrawlerSearchRow, GroupState, SearchView } from "./runSearch";

/*
 * 통합 검색 드롭다운의 뷰 모델: 검색 결과 · 받는 중 · 최근 검색을 묶음과 줄(SearchDropdownGroup)로 만든다.
 * 그리기는 SearchPanel 이 한다.
 */

/** 드롭다운에 넘길 묶음과, 줄을 골랐을 때 최근 검색에 더할 값(불러오기 줄은 없다). */
export interface SearchPanelModel {
  groups: SearchDropdownGroup[];
  recentFor: ReadonlyMap<string, RecentInput>;
  /** 틀의 이름(region aria-label) */
  label: string;
  /** 고른 줄이 없을 때의 알림. 없으면 "검색 결과 N개", 빈 글자면 알리지 않는다. */
  summary?: string;
}

/** 받침이 있으면 '이', 없으면 '가'(숫자는 읽는 소리, 그 밖의 글자는 '가'). */
function particleIGa(word: string): "이" | "가" {
  return hasFinalConsonant(word) ? "이" : "가";
}

const trophies = (n: number) => (
  <>
    <Trophy className="isg-icon" aria-hidden="true" />
    {formatNumber(n)}
  </>
);

/** 이벤트 줄 맨 앞 모드 작은 칸(ModeLabel tile 의 칸만, 이름은 옆 제목이 보인다). */
function ModeTile({ iconUrl }: { iconUrl: string | null }) {
  return (
    <span className="isg-mode isg-mode--tile" aria-hidden="true">
      <span className="isg-mode__tile" aria-hidden="true">
        <GameImage src={iconUrl} alt="" />
      </span>
    </span>
  );
}

/** 아직 모으지 않은 태그 줄의 얼굴 칸(플레이어 `user` · 클럽 `shield`). */
function UnknownTile({ type }: { type: "player" | "club" }) {
  const Icon = type === "player" ? User : Shield;
  return (
    <span className="isg-avatar isg-avatar--neutral" aria-hidden="true">
      <Icon className="isg-icon" aria-hidden="true" />
    </span>
  );
}

type Row = SearchDropdownItem & { recent?: RecentInput };

function playerRow(p: Player, nameQuery: string, tagQuery: string): Row {
  const tag = normalizeTag(p.tag);
  const rank = p.ranked?.current.rank;
  const sub = rank ? `${tag} · ${rankedRankLabel(rank)}` : tag;
  return {
    key: `player:${tag}`,
    href: routes.player(tag),
    name: p.name,
    title: <Highlight text={p.name} query={nameQuery} />,
    sub: <Highlight text={sub} query={tagQuery} />,
    media: <BrawlerAvatar type="player" name={p.name} imageUrl={p.iconImageUrl} decorative aria-hidden="true" />,
    end: trophies(p.trophies),
    recent: recentOf.player(p),
  };
}

function clubRow(c: Club, nameQuery: string, tagQuery: string): Row {
  const tag = normalizeTag(c.tag);
  const sub = `${tag} · 멤버 ${c.members.length}/${CLUB_MAX_MEMBERS}`;
  return {
    key: `club:${tag}`,
    href: routes.club(tag),
    name: c.name,
    title: <Highlight text={c.name} query={nameQuery} />,
    sub: <Highlight text={sub} query={tagQuery} />,
    media: <BrawlerAvatar type="club" name={c.name} imageUrl={c.badgeImageUrl} decorative aria-hidden="true" />,
    end: trophies(c.trophies),
    recent: recentOf.club(c),
  };
}

function brawlerRow({ brawler: b, tier, winRate }: BrawlerSearchRow, query: string): Row {
  return {
    key: `brawler:${b.id}`,
    href: routes.brawler(b.id),
    name: b.name,
    title: <Highlight text={b.name} query={query} />,
    sub: roleLabel(b.role),
    media: (
      <BrawlerAvatar name={b.name} imageUrl={b.portraitImageUrl} rarity={brawlerRarityKey(b.rarity)} decorative aria-hidden="true" />
    ),
    end:
      tier !== null && winRate !== null ? (
        <>
          <TierBadge tier={tier} size="sm" />
          {formatPercent(winRate)}
        </>
      ) : undefined,
    recent: recentOf.brawler(b),
  };
}

function eventRow(e: BattleEvent, query: string): Row {
  return {
    key: `event:${e.id}`,
    href: routes.event(e.id),
    name: e.mapName,
    title: <Highlight text={e.mapName} query={query} />,
    sub: e.mode?.name,
    media: <ModeTile iconUrl={e.mode?.iconImageUrl ?? null} />,
    recent: recentOf.event(e),
  };
}

function loadRow(type: "player" | "club", tag: string): Row {
  return {
    key: `load-${type}:${tag}`,
    href: type === "player" ? routes.player(tag) : routes.club(tag),
    name: tag,
    media: <UnknownTile type={type} />,
    end: <SearchDropdownGo />,
  };
}


function group<T>(
  key: SearchGroupKey,
  state: GroupState<T>,
  opts: {
    query: string;
    limit: number;
    toRow: (item: T) => Row;
    /** 머리 옆 수. 정확히 알 때만(다음 쪽이 있으면 모른다) */
    count?: (items: T[], hasMore: boolean) => string | undefined;
    /** 0건일 때 빈 문구 대신 둘 줄(불러오기) */
    whenEmpty?: Row | null;
  },
): { group: SearchDropdownGroup; rows: Row[] } | null {
  if (state.status === "hidden") return null;
  if (state.status === "error") {
    return { group: { key, label: SEARCH_GROUP_LABEL[key], items: [], empty: searchGroupFailedText(key) }, rows: [] };
  }
  const rows = state.items.slice(0, opts.limit).map(opts.toRow);
  if (rows.length === 0 && opts.whenEmpty) rows.push(opts.whenEmpty);
  return {
    group: {
      key,
      label: SEARCH_GROUP_LABEL[key],
      count: opts.count?.(state.items, state.hasMore),
      items: rows,
      empty: `'${opts.query}'${particleIGa(opts.query)} 들어간 ${SEARCH_GROUP_LABEL[key]}${particleIGa(SEARCH_GROUP_LABEL[key])} 없어요`,
    },
    rows,
  };
}

function toModel(parts: ({ group: SearchDropdownGroup; rows: Row[] } | null)[], label: string, summary?: string): SearchPanelModel {
  const present = parts.filter((p): p is { group: SearchDropdownGroup; rows: Row[] } => p !== null);
  const recentFor = new Map<string, RecentInput>();
  for (const { rows } of present) for (const row of rows) if (row.recent) recentFor.set(row.key, row.recent);
  return { groups: present.map((p) => p.group), recentFor, label, summary };
}

/**
 * 검색 결과 묶음(묶음 순서 플레이어 · 클럽 · 브롤러 · 이벤트, 묶음마다 `limit` 줄).
 * 이름 검색은 이름의 일치 부분을, 태그 검색은 아래 줄의 태그를 `mark` 로 감싼다. 숨긴 묶음은 그리지 않는다.
 * 머리 옆 수는 정확할 때만: 브롤러 · 이벤트는 받은 전체 수, 플레이어 · 클럽은 다음 쪽이 없을 때만. 태그 검색은 수를 쓰지 않는다.
 */
export function resultsPanel(view: SearchView, limit: number): SearchPanelModel {
  const byTag = view.mode !== "name";
  const nameQuery = byTag ? "" : view.query;
  const tagQuery = byTag ? (view.tag ?? "") : "";
  const exact = (unit: string) => (items: unknown[], hasMore: boolean) =>
    byTag || hasMore ? undefined : `${items.length}${unit}`;
  const total = (items: unknown[]) => `${items.length}개`;

  return toModel(
    [
      group("players", view.players, {
        query: view.query,
        limit,
        toRow: (p) => playerRow(p, nameQuery, tagQuery),
        count: exact("명"),
        whenEmpty: view.loadable.player && view.tag ? loadRow("player", view.tag) : null,
      }),
      group("clubs", view.clubs, {
        query: view.query,
        limit,
        toRow: (c) => clubRow(c, nameQuery, tagQuery),
        count: exact("개"),
        whenEmpty: view.loadable.club && view.tag ? loadRow("club", view.tag) : null,
      }),
      group("brawlers", view.brawlers, { query: view.query, limit, toRow: (b) => brawlerRow(b, view.query), count: total }),
      group("events", view.events, { query: view.query, limit, toRow: (e) => eventRow(e, view.query), count: total }),
    ],
    `${view.query} 검색 결과`,
  );
}

/**
 * 결과를 기다리는 동안(디바운스 · 응답 전): 그 검색어의 묶음 머리만 두고 줄 · 빈 문구 · 수는 두지 않는다.
 * 앞 검색어의 결과를 비추지 않고, 떠 있는 창이 글자마다 닫혔다 열리지 않게 한다. 알림은 비운다.
 */
export function loadingPanel(query: string): SearchPanelModel {
  const q = query.trim();
  const keys: SearchGroupKey[] = isTagQuery(q) ? ["players", "clubs"] : ["players", "clubs", "brawlers", "events"];
  return toModel(
    keys.map((key) => ({ group: { key, label: SEARCH_GROUP_LABEL[key], items: [] }, rows: [] })),
    `${q} 검색 결과`,
    "",
  );
}

function recentMedia(e: RecentEntry): ReactNode {
  switch (e.type) {
    case "player":
      return <BrawlerAvatar type="player" name={e.name} imageUrl={e.imageUrl} decorative aria-hidden="true" />;
    case "club":
      return <BrawlerAvatar type="club" name={e.name} imageUrl={e.imageUrl} decorative aria-hidden="true" />;
    case "brawler":
      // 저장 값에 희귀도가 없어 희귀도 바탕은 비운다
      return <BrawlerAvatar name={e.name} imageUrl={e.imageUrl} rarity={null} decorative aria-hidden="true" />;
    case "event":
      return <ModeTile iconUrl={e.imageUrl} />;
  }
}

const RECENT_HREF: Record<RecentType, (key: string) => string> = {
  player: routes.player,
  club: routes.club,
  brawler: routes.brawler,
  event: routes.event,
};

/** 입력 전 최근 검색: 줄마다 지우기, 머리에 "모두 지우기"(0건이면 없음). 고르면 맨 앞으로 다시 더한다. */
export function recentsPanel(
  entries: RecentEntry[],
  actions: { deleteEntry: (type: RecentType, key: string) => void; clear: () => void },
): SearchPanelModel {
  const rows: Row[] = entries.map((e) => ({
    key: `recent:${e.type}:${e.key}`,
    href: RECENT_HREF[e.type](e.key),
    name: e.name,
    sub: e.sub ?? undefined,
    media: recentMedia(e),
    onRemove: () => actions.deleteEntry(e.type, e.key),
    recent: { type: e.type, key: e.key, name: e.name, imageUrl: e.imageUrl, sub: e.sub },
  }));
  return toModel(
    [
      {
        group: {
          key: "recents",
          label: "최근 검색",
          items: rows,
          empty: "최근 검색이 없어요",
          action: rows.length > 0 ? { label: "모두 지우기", onClick: actions.clear } : undefined,
        },
        rows,
      },
    ],
    "통합 검색",
    "",
  );
}
