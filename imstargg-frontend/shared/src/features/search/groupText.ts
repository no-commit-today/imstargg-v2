import { hasFinalConsonant } from "@/lib/korean";

/** 검색 묶음의 이름과 실패 · 빈 문구. 드롭다운(SearchPanel)과 검색 쪽(app/search)이 같은 글자를 쓴다. */
export const SEARCH_GROUP_LABEL = { brawlers: "브롤러", events: "이벤트", players: "플레이어", clubs: "클럽" } as const;
const SEARCH_GROUP_OBJECT = { brawlers: "브롤러를", events: "이벤트를", players: "플레이어를", clubs: "클럽을" } as const;
export type SearchGroupKey = keyof typeof SEARCH_GROUP_LABEL;

/** 실패 문구(묶음 전체 실패 · 더 보기 실패 모두): '플레이어를 불러오지 못했어요'. */
export const searchGroupFailedText = (key: SearchGroupKey) => `${SEARCH_GROUP_OBJECT[key]} 불러오지 못했어요`;

/** 받침이 있으면 '이', 없으면 '가'(숫자는 읽는 소리, 그 밖의 글자는 '가'). */
function particleIGa(word: string): "이" | "가" {
  return hasFinalConsonant(word) ? "이" : "가";
}

/** 0건인 묶음의 문구: '콜트'가 들어간 이벤트가 없어요. */
export function searchGroupEmptyText(key: SearchGroupKey, query: string): string {
  const label = SEARCH_GROUP_LABEL[key];
  return `'${query}'${particleIGa(query)} 들어간 ${label}${particleIGa(label)} 없어요`;
}
