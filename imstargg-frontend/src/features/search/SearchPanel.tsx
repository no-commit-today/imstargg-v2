import type { ReactNode } from "react";
import { Shield, Trophy, User } from "lucide-react";
import {
  BrawlerAvatar,
  GameImage,
  Highlight,
  SearchDropdown,
  SearchDropdownGo,
  TierBadge,
  type Rarity,
  type SearchDropdownGroup,
  type SearchDropdownItem,
  type SearchDropdownState,
} from "@/ds/components";
import type { BrawlerRarity } from "@/domains/brawler/dto";
import { ROLE_LABEL_KO } from "@/domains/brawler/labels";
import type { Club } from "@/domains/club/model";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { rankedRankLabel } from "@/domains/enums/rankedRank";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { isTagQuery, normalizeTag } from "@/lib/tag";
import type { RecentEntry, RecentKind } from "@/web/recentSearchStorage";
import { recentOf, type RecentInput } from "./recents";
import type { BrawlerSearchRow, GroupState, SearchView } from "./runSearch";

/** 드롭다운에 넘길 묶음과, 줄을 골랐을 때 최근 검색에 더할 값(불러오기 줄은 없다). */
export interface SearchPanelModel {
  groups: SearchDropdownGroup[];
  recentFor: ReadonlyMap<string, RecentInput>;
  /** 틀의 이름(region aria-label) */
  label: string;
  /** 고른 줄이 없을 때의 알림. 없으면 "검색 결과 N개", 빈 글자면 알리지 않는다. */
  summary?: string;
}

// BrawlerAvatar README 의 희귀도 대응
const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

/** 받침이 있으면 '이', 없으면 '가'(숫자는 읽는 소리, 그 밖의 글자는 '가'). */
function particleIGa(word: string): "이" | "가" {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0 ? "이" : "가";
  if (/[0-9]/.test(last)) return "013678".includes(last) ? "이" : "가"; // 영 일 삼 육 칠 팔
  return "가";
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
function UnknownTile({ kind }: { kind: "player" | "club" }) {
  const Icon = kind === "player" ? User : Shield;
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
    media: <BrawlerAvatar kind="player" name={p.name} imageUrl={p.iconImageUrl} decorative aria-hidden="true" />,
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
    media: <BrawlerAvatar kind="club" name={c.name} imageUrl={c.badgeImageUrl} decorative aria-hidden="true" />,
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
    sub: ROLE_LABEL_KO[b.role],
    media: (
      <BrawlerAvatar name={b.name} imageUrl={b.portraitImageUrl} rarity={RARITY[b.rarity]} decorative aria-hidden="true" />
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

function loadRow(kind: "player" | "club", tag: string): Row {
  return {
    key: `load-${kind}:${tag}`,
    href: kind === "player" ? routes.player(tag) : routes.club(tag),
    name: tag,
    media: <UnknownTile kind={kind} />,
    end: <SearchDropdownGo />,
  };
}

const LABEL = { players: "플레이어", clubs: "클럽", brawlers: "브롤러", events: "이벤트" } as const;
const OBJECT = { players: "플레이어를", clubs: "클럽을", brawlers: "브롤러를", events: "이벤트를" } as const;
type GroupKey = keyof typeof LABEL;

function group<T>(
  key: GroupKey,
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
    return { group: { key, label: LABEL[key], items: [], empty: `${OBJECT[key]} 불러오지 못했어요` }, rows: [] };
  }
  const rows = state.items.slice(0, opts.limit).map(opts.toRow);
  if (rows.length === 0 && opts.whenEmpty) rows.push(opts.whenEmpty);
  return {
    group: {
      key,
      label: LABEL[key],
      count: opts.count?.(state.items, state.hasMore),
      items: rows,
      empty: `'${opts.query}'${particleIGa(opts.query)} 들어간 ${LABEL[key]}${particleIGa(LABEL[key])} 없어요`,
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
  const keys: GroupKey[] = isTagQuery(q) ? ["players", "clubs"] : ["players", "clubs", "brawlers", "events"];
  return toModel(
    keys.map((key) => ({ group: { key, label: LABEL[key], items: [] }, rows: [] })),
    `${q} 검색 결과`,
    "",
  );
}

function recentMedia(e: RecentEntry): ReactNode {
  switch (e.kind) {
    case "player":
      return <BrawlerAvatar kind="player" name={e.name} imageUrl={e.imageUrl} decorative aria-hidden="true" />;
    case "club":
      return <BrawlerAvatar kind="club" name={e.name} imageUrl={e.imageUrl} decorative aria-hidden="true" />;
    case "brawler":
      // 저장 값에 희귀도가 없어 희귀도 바탕은 비운다
      return <BrawlerAvatar name={e.name} imageUrl={e.imageUrl} rarity={null} decorative aria-hidden="true" />;
    case "event":
      return <ModeTile iconUrl={e.imageUrl} />;
  }
}

const RECENT_HREF: Record<RecentKind, (key: string) => string> = {
  player: routes.player,
  club: routes.club,
  brawler: routes.brawler,
  event: routes.event,
};

/** 입력 전 최근 검색: 줄마다 지우기, 머리에 "모두 지우기"(0건이면 없음). 고르면 맨 앞으로 다시 더한다. */
export function recentsPanel(
  entries: RecentEntry[],
  actions: { remove: (kind: RecentKind, key: string) => void; clear: () => void },
): SearchPanelModel {
  const rows: Row[] = entries.map((e) => ({
    key: `recent:${e.kind}:${e.key}`,
    href: RECENT_HREF[e.kind](e.key),
    name: e.name,
    sub: e.sub ?? undefined,
    media: recentMedia(e),
    onRemove: () => actions.remove(e.kind, e.key),
    recent: { kind: e.kind, key: e.key, name: e.name, imageUrl: e.imageUrl, sub: e.sub },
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

export type SearchPanelProps = {
  /** useSearchDropdown(...).dropdownProps — 묶음은 model.groups 로 만든 것 */
  dropdown: SearchDropdownState;
  model: SearchPanelModel;
  /** float: 1024 이상 검색 칸 아래에 뜬다. page: 1024 미만 검색 화면의 문서 흐름. */
  variant: "float" | "page";
};

/** 통합 검색 드롭다운 내용(최근 검색 · 묶음 넷). 묶음 제목은 h2(홈 · 검색 화면의 h1 바로 아래, 헤더는 위 제목이 없다). */
export function SearchPanel({ dropdown, model, variant }: SearchPanelProps) {
  return (
    <SearchDropdown {...dropdown} variant={variant} label={model.label} summary={model.summary} headingLevel={2} />
  );
}
