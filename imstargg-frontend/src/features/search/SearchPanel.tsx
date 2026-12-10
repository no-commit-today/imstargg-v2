import { SearchDropdown, type SearchDropdownState } from "@/ds/components";
import type { SearchPanelModel } from "./searchPanelModel";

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
