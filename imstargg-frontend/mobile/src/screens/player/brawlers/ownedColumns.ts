import type { OwnedSortKey } from "@/features/owned-brawlers/ownedRows";
import { columnWidth, RATE_AFTER_NUMBER_WIDTH, RATE_WIDTH, type TableColumn } from "~/ds/table/columns";

/** 정렬 기준은 열보다 많다. 열에 없는 기준은 정렬 셀렉트에서만 고른다. */
export type OwnedColumn = OwnedSortKey | "toggle";

const TOGGLE_WIDTH = 44;

export const OWNED_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill", sortable: true },
  { key: "battles", title: "전투", width: RATE_WIDTH, sortable: true },
  { key: "winRate", title: "승률", width: RATE_AFTER_NUMBER_WIDTH, sortable: true },
  { key: "toggle", title: "", width: TOGGLE_WIDTH },
] as const satisfies readonly TableColumn<OwnedColumn>[];

/** 이름 칸에서 숫자 밖의 것: 왼쪽 12 · 초상 52 · 사이 8 · 역할 그림 17 · 사이 4 · 오른쪽 4. */
const BESIDE_NUMBERS = 97;
/** 1배에서 잰 'P11 · 1,248' 의 폭 69 와, 안드로이드가 글자 크기를 px 로 올림해 늘어나는 1. */
const POWER_AND_TROPHIES = 70;

/** 이름 아래의 작은 줄에 파워와 트로피가 함께 드는가. 줄마다 달라지지 않게 화면이 한 번 정한다. */
export function powerFits(tableWidth: number, scale: number): boolean {
  const others = columnWidth(RATE_WIDTH, scale) + columnWidth(RATE_AFTER_NUMBER_WIDTH, scale) + TOGGLE_WIDTH;
  return tableWidth - others - BESIDE_NUMBERS >= Math.ceil(POWER_AND_TROPHIES * scale);
}
