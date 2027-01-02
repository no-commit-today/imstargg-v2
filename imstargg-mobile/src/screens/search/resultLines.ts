import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { SearchGroupKey } from "@/features/search/groupText";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import type { BrawlerSearchRow, GroupState, SearchView } from "@/features/search/runSearch";
import { orderedPlayers, visibleSearchGroups } from "@/features/search/searchView";
import { HREF, type PanelRow } from "./panelGroups";
import type { FoundProfile } from "./seedProfile";
import type { MoreState } from "./useFoundPages";

/** 쪽마다 이어 받는 묶음. */
export type PagedGroup = "players" | "clubs";
/** 묶음 하나의 지금까지 받은 줄과 [더 보기]의 상태. */
type Pages<T> = { items: readonly T[]; more: MoreState | null };
type PagesByGroup = { players: Pages<Player>; clubs: Pages<Club> };

/** 결과 목록의 한 줄. last 는 카드의 끝 줄이다. */
export type SearchLine = { key: string; last?: boolean } & (
  | {
      type: "head";
      group: SearchGroupKey;
      /** 제목 아래의 표 머리. 실패한 묶음에는 없다. */
      table: "rows" | "load" | null;
      /** 첫 카드라 위와 떨어지지 않는다. */
      first: boolean;
    }
  | { type: "brawler"; row: BrawlerSearchRow }
  | { type: "event"; event: BattleEvent }
  | { type: "player"; player: Player }
  | { type: "club"; club: Club }
  | { type: "load"; target: "player" | "club"; tag: string }
  | { type: "error"; group: SearchGroupKey }
  | { type: "more"; group: PagedGroup; state: MoreState }
);

const itemsOf = <T>(state: GroupState<T>): T[] => (state.status === "ok" ? state.items : []);

/** 묶음에서 찾은 줄. */
function foundLines(view: SearchView, group: SearchGroupKey, pages: PagesByGroup | undefined): SearchLine[] {
  switch (group) {
    case "brawlers":
      return itemsOf(view.brawlers).map((row) => ({ type: "brawler", key: `brawler:${row.brawler.id}`, row }));
    case "events":
      return itemsOf(view.events).map((event) => ({ type: "event", key: `event:${event.id}`, event }));
    case "players":
      return orderedPlayers(view, [...(pages?.players.items ?? itemsOf(view.players))]).map((player) => ({ type: "player", key: `player:${player.tag}`, player }));
    case "clubs":
      return (pages?.clubs.items ?? itemsOf(view.clubs)).map((club) => ({ type: "club", key: `club:${club.tag}`, club }));
  }
}

/** 묶음의 [더 보기] 줄. */
function moreLines(group: SearchGroupKey, pages: PagesByGroup | undefined): SearchLine[] {
  if (group !== "players" && group !== "clubs") return [];
  const state = pages?.[group].more;
  return state ? [{ type: "more", key: `more:${group}`, group, state }] : [];
}

function linesOf(view: SearchView, group: SearchGroupKey, first: boolean, pages: PagesByGroup | undefined): SearchLine[] {
  const head = { type: "head", key: `head:${group}`, group, first } as const;
  if (view[group].status === "error") return [{ ...head, table: null }, { type: "error", key: `error:${group}`, group, last: true }];

  const found = foundLines(view, group, pages);
  if (found.length > 0) {
    const rows = [...found, ...moreLines(group, pages)];
    return [{ ...head, table: "rows" }, ...rows.slice(0, -1), { ...rows.at(-1)!, last: true }];
  }

  // 태그로 찾은 플레이어와 클럽만 0건이어도 보인다
  const target = group === "players" ? "player" : "club";
  return [{ ...head, table: "load" }, { type: "load", key: `load:${target}`, target, tag: view.tag!, last: true }];
}

/** 결과를 줄의 목록으로 편다. 이벤트는 쪽이 없어 수백 줄이 오기도 해, 보이는 줄만 그리게 카드로 묶지 않는다. pages 가 있으면 플레이어와 클럽은 그 줄이다. */
export const resultLines = (view: SearchView, pages?: PagesByGroup): SearchLine[] =>
  visibleSearchGroups(view).flatMap((group, i) => linesOf(view, group, i === 0, pages));

/** 끝난 더 보기. after 는 누르기 전의 끝 줄이고, 붙은 것이 없으면 null 이다. */
export type LoadedMore = { group: PagedGroup; after: string | null };

const ROW_TYPE = { players: "player", clubs: "club" } as const;

/** 묶음의 끝 줄의 키. [더 보기]는 세지 않는다. */
export const lastRowKeyOf = (lines: readonly SearchLine[], group: PagedGroup): string | undefined => lines.findLast(({ type }) => type === ROW_TYPE[group])?.key;

/** 더 보기 뒤에 읽기 초점이 갈 줄의 키. 앞의 끝 줄 다음 줄이고, 받지 못했으면 다시 시도가 있는 줄이다. */
export function readerKeyOf(lines: readonly SearchLine[], { group, after }: LoadedMore): string | undefined {
  const isMore = (line: SearchLine, state: MoreState) => line.type === "more" && line.group === group && line.state === state;
  if (after === null) return lines.find((line) => isMore(line, "failed"))?.key;
  // 이름이 꼭 맞는 사람은 맨 앞으로 가므로 새로 붙은 첫 줄로 정하지 않는다
  const next = lines[lines.findIndex(({ key }) => key === after) + 1];
  return next && (next.type === ROW_TYPE[group] || isMore(next, "ready")) ? next.key : undefined;
}

type LineLink = Pick<PanelRow, "href" | "recent" | "found">;

const toLink = (recent: RecentInput, found?: FoundProfile): LineLink => ({ href: HREF[recent.type](recent.key), recent, found });

/** 줄을 누르면 가는 곳과 최근 검색에 더할 값, 상세의 앞 값. 누르지 않는 줄은 null 이다. */
export function linkOf(line: SearchLine): LineLink | null {
  switch (line.type) {
    case "brawler":
      return toLink(recentOf.brawler(line.row.brawler));
    case "event":
      return toLink(recentOf.event(line.event), { type: "event", value: line.event });
    case "player":
      return toLink(recentOf.player(line.player), { type: "player", value: line.player });
    case "club":
      return toLink(recentOf.club(line.club), { type: "club", value: line.club });
    case "load":
      return { href: HREF[line.target](line.tag), recent: null };
    default:
      return null;
  }
}
