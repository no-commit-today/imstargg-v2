import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { sizes, space } from "~/ds/tokens";

/**
 * 열의 폭. fill 은 남는 폭이다. 숫자 열은 기기의 글자를 키우면 숫자가 차지하는 만큼만 넓어진다.
 * text 는 1배에서 잰 글자의 폭이고 gap 은 옆 숫자와의 사이다.
 */
export type ColumnWidth = "fill" | number | { base: number; text: number; gap: number };
type TextColumnWidth = Exclude<ColumnWidth, "fill">;

export type TableColumn<K extends string = string> = {
  /** toggle 은 펼침 단추의 열이다. 폭은 44 다. */
  key: K;
  /** 비면 머리에 자리만 둔다. */
  title: string;
  width: ColumnWidth;
  /** 적지 않으면 fill 은 start, 나머지는 end 다. */
  align?: "start" | "center" | "end";
  /** 제목이 정렬 단추가 된다. */
  sortable?: boolean;
  /** 제목 뒤의 물음표에 뜨는 뜻. */
  description?: string;
};

/** 승률 · 픽률. '100.0%' 는 앞 칸의 빈 여백으로 번진다. 앞 칸이 숫자인 승률은 붙어 읽히므로 RATE_AFTER_NUMBER_WIDTH 를 쓴다. */
export const RATE_WIDTH: TextColumnWidth = { base: 56, text: 42, gap: 10 };
/** 전투 수처럼 숫자인 칸 뒤에 선 승률. '100.0%' 의 폭이다. */
export const RATE_AFTER_NUMBER_WIDTH: TextColumnWidth = { base: 56, text: 54, gap: 2 };
/** 끝 열에 선 승률. 오른쪽 여백만큼 넓다. */
export const LAST_RATE_WIDTH: TextColumnWidth = { base: 64, text: 42, gap: 18 };
/** 끝 열에 선 승률과 그 아래의 '전체 대비 +18.8%p'. */
export const LAST_RATE_DIFF_WIDTH: TextColumnWidth = { base: 122, text: 108, gap: 14 };
/** 끝 열에 선 전투 수. 일곱 자리가 앞 숫자와 겹치지 않는다. */
export const LAST_BATTLES_WIDTH: TextColumnWidth = { base: 88, text: 68, gap: 12 };
/** 평균 순위. 숫자보다 넓은 제목이 폭을 정한다. gap 은 제목 뒤의 화살표와 오른쪽 여백이다. */
export const AVERAGE_RANK_WIDTH: TextColumnWidth = { base: 80, text: 48, gap: 20 };
/** 끝 열에 선 평균 순위. gap 은 제목 뒤의 화살표와 물음표를 걸 오른쪽 여백이다. */
export const LAST_AVERAGE_RANK_WIDTH: TextColumnWidth = { base: 96, text: 48, gap: 48 };
/** 끝 열에 선 클럽의 일곱 자리 트로피. */
export const TROPHY_WIDTH: TextColumnWidth = { base: 92, text: 71, gap: 16 };

export function columnWidth(width: TextColumnWidth, scale: number): number {
  return typeof width === "number" ? width : Math.max(width.base, Math.ceil(width.text * scale + width.gap));
}

/** 이름 20 과 작은 줄 18 이 드는 줄 높이. 목록이 그리지 않은 줄의 자리도 알게 정해 둔다. */
export function rowHeight(scale: number): number {
  return Math.max(sizes["row-h-mobile"], Math.ceil(38 * scale) + 2);
}

/** 기기의 글자는 칸을 넘으면 … 로 줄어든다. 긴 숫자('100.0%')가 앞 칸의 빈 여백으로 번질 폭이다. */
const SPILL = space[12];
/** 물음표는 글자 뒤의 여백에 건다. 끝 열에서는 화면의 여백 16 까지 더해 누르는 폭 48 이 드는 만큼 비운다. */
const LAST_DESCRIBED_END = space[32];
const ALIGN_ITEMS = { start: "flex-start", center: "center", end: "flex-end" } as const;

export function alignOf({ width, align = width === "fill" ? "start" : "end" }: TableColumn) {
  return align;
}

/** 머리와 줄이 함께 쓰는 칸의 자리. */
export function cellStyle(columns: readonly TableColumn[], index: number, scale: number): StyleProp<ViewStyle> {
  const column = columns[index]!;
  const align = alignOf(column);
  const spill = align === "end" ? SPILL : 0;
  const start = index === 0 ? space[12] : space[8];
  const lastEnd = column.description ? LAST_DESCRIBED_END : space[12];
  const end = index === columns.length - 1 ? lastEnd : space[4];
  return [
    styles.cell,
    column.width === "fill" ? styles.fill : { width: columnWidth(column.width, scale) + spill, marginLeft: -spill },
    { alignItems: ALIGN_ITEMS[align], paddingLeft: align === "start" ? start : 0, paddingRight: align === "center" ? 0 : end },
  ];
}

const styles = StyleSheet.create({
  // 번진 칸이 앞 칸의 버튼을 덮지 않는다
  cell: { pointerEvents: "box-none" },
  fill: { flex: 1, minWidth: 0 },
});
