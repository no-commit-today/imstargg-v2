import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { SearchGroupKey } from "@/features/search/groupText";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import type { BrawlerSearchRow, GroupState, SearchView } from "@/features/search/runSearch";
import { orderedPlayers, visibleSearchGroups } from "@/features/search/searchView";
import { HREF, type PanelRow } from "./panelGroups";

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
);

const itemsOf = <T>(state: GroupState<T>): T[] => (state.status === "ok" ? state.items : []);

/** 묶음에서 찾은 줄. */
function foundLines(view: SearchView, group: SearchGroupKey): SearchLine[] {
  switch (group) {
    case "brawlers":
      return itemsOf(view.brawlers).map((row) => ({ type: "brawler", key: `brawler:${row.brawler.id}`, row }));
    case "events":
      return itemsOf(view.events).map((event) => ({ type: "event", key: `event:${event.id}`, event }));
    case "players":
      return orderedPlayers(view, itemsOf(view.players)).map((player) => ({ type: "player", key: `player:${player.tag}`, player }));
    case "clubs":
      return itemsOf(view.clubs).map((club) => ({ type: "club", key: `club:${club.tag}`, club }));
  }
}

function linesOf(view: SearchView, group: SearchGroupKey, first: boolean): SearchLine[] {
  const head = { type: "head", key: `head:${group}`, group, first } as const;
  if (view[group].status === "error") return [{ ...head, table: null }, { type: "error", key: `error:${group}`, group, last: true }];

  const found = foundLines(view, group);
  if (found.length > 0) return [{ ...head, table: "rows" }, ...found.slice(0, -1), { ...found.at(-1)!, last: true }];

  // 태그로 찾은 플레이어와 클럽만 0건이어도 보인다
  const target = group === "players" ? "player" : "club";
  return [{ ...head, table: "load" }, { type: "load", key: `load:${target}`, target, tag: view.tag!, last: true }];
}

/** 결과를 줄의 목록으로 편다. 이벤트는 쪽이 없어 수백 줄이 오기도 해, 보이는 줄만 그리게 카드로 묶지 않는다. */
export const resultLines = (view: SearchView): SearchLine[] => visibleSearchGroups(view).flatMap((group, i) => linesOf(view, group, i === 0));

type LineLink = Pick<PanelRow, "href" | "recent">;

const toLink = (recent: RecentInput): LineLink => ({ href: HREF[recent.type](recent.key), recent });

/** 줄을 누르면 가는 곳과 최근 검색에 더할 값. 누르지 않는 줄은 null 이다. */
export function linkOf(line: SearchLine): LineLink | null {
  switch (line.type) {
    case "brawler":
      return toLink(recentOf.brawler(line.row.brawler));
    case "event":
      return toLink(recentOf.event(line.event));
    case "player":
      return toLink(recentOf.player(line.player));
    case "club":
      return toLink(recentOf.club(line.club));
    case "load":
      return { href: HREF[line.target](line.tag), recent: null };
    default:
      return null;
  }
}
