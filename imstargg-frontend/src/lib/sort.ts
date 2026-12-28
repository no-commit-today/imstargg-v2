export type SortOrder = "descending" | "ascending";
export type TableSort<K extends string = string> = { key: K; order: SortOrder };

/** README 정렬 순서: 쉬는 열은 내림차순부터, 정렬 중인 열은 오름차순 · 내림차순을 오간다. */
export function nextSortOrder(current: SortOrder | null): SortOrder {
  return current === "descending" ? "ascending" : "descending";
}
