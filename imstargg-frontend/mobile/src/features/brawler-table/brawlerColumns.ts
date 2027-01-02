import { columnWidth, RATE_WIDTH, type TableColumn } from "~/ds/table/columns";

export type BrawlerColumn = "name" | "tier" | "winRate" | "pickRate" | "toggle";

const TIER_WIDTH = 44;
const TOGGLE_WIDTH = 44;

const COLUMNS: readonly TableColumn<BrawlerColumn>[] = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "tier", title: "티어", width: TIER_WIDTH, align: "center", sortable: true },
  { key: "winRate", title: "승률", width: RATE_WIDTH, sortable: true },
  { key: "pickRate", title: "픽률", width: RATE_WIDTH, sortable: true },
  { key: "toggle", title: "", width: TOGGLE_WIDTH },
];
const WITHOUT_PICK_RATE = COLUMNS.filter(({ key }) => key !== "pickRate");

/** 표의 열. 픽률의 열이 없으면 픽률은 펼친 내용의 첫 항목이다. */
export const brawlerColumns = (showPickRate: boolean): readonly TableColumn<BrawlerColumn>[] => (showPickRate ? COLUMNS : WITHOUT_PICK_RATE);

/** 이름 칸에서 이름 밖의 것: 왼쪽 12 · 초상 52 · 사이 8 · 오른쪽 4. */
const BESIDE_NAME = 76;
/** 1배에서 잰 세 글자 이름의 폭 36.3 과, 안드로이드가 글자 크기를 px 로 올림해 늘어나는 1. */
const THREE_LETTERS = 37.3;

/** 이 폭의 이름 칸에 세 글자 이름이 드는가. */
export const threeLettersFit = (nameWidth: number, scale: number): boolean => nameWidth - BESIDE_NAME >= Math.ceil(THREE_LETTERS * scale);

/** 픽률의 열을 두어도 세 글자 이름이 드는가. 줄마다 달라지지 않게 화면이 한 번 정한다. */
export function pickRateFits(tableWidth: number, scale: number): boolean {
  const others = TIER_WIDTH + 2 * columnWidth(RATE_WIDTH, scale) + TOGGLE_WIDTH;
  return threeLettersFit(tableWidth - others, scale);
}
