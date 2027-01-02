import type { Player } from "@/domains/player/model";
import type { SearchGroupKey } from "./groupText";
import { exactNameFirst, type GroupState, type SearchView } from "./runSearch";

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

function shows(state: GroupState<unknown>, loadable = false): boolean {
  if (state.status === "hidden") return false;
  if (state.status === "error") return true;
  return state.items.length > 0 || loadable;
}

/**
 * 검색 결과 화면에 보이는 묶음의 차례: 브롤러 → 이벤트 → 플레이어 → 클럽. 드롭다운의 차례(searchPanelModel)와 다르다.
 * 결과가 없는 묶음은 숨기고(조사 1.3), 실패한 묶음은 그 묶음만 오류로 둔다. 태그 검색의 0건 묶음은 '불러오기' 줄이 있으면 둔다.
 */
export function visibleSearchGroups(view: SearchView): SearchGroupKey[] {
  const keys: SearchGroupKey[] = [];
  if (shows(view.brawlers)) keys.push("brawlers");
  if (shows(view.events)) keys.push("events");
  if (shows(view.players, view.loadable.player)) keys.push("players");
  if (shows(view.clubs, view.loadable.club)) keys.push("clubs");
  return keys;
}
