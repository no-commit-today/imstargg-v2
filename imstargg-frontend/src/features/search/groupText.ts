/** 검색 묶음의 이름과 실패 문구. 드롭다운(SearchPanel)과 검색 쪽(app/search)이 같은 글자를 쓴다. */
export const SEARCH_GROUP_LABEL = { brawlers: "브롤러", events: "이벤트", players: "플레이어", clubs: "클럽" } as const;
const SEARCH_GROUP_OBJECT = { brawlers: "브롤러를", events: "이벤트를", players: "플레이어를", clubs: "클럽을" } as const;
export type SearchGroupKey = keyof typeof SEARCH_GROUP_LABEL;

/** 실패 문구(묶음 전체 실패 · 더 보기 실패 모두): '플레이어를 불러오지 못했어요'. */
export const searchGroupFailedText = (key: SearchGroupKey) => `${SEARCH_GROUP_OBJECT[key]} 불러오지 못했어요`;
