import { StyleSheet } from "react-native";
import { AVERAGE_RANK_WIDTH, cellStyle, columnWidth, LAST_AVERAGE_RANK_WIDTH, LAST_BATTLES_WIDTH, LAST_RATE_DIFF_WIDTH, LAST_RATE_WIDTH, RATE_AFTER_NUMBER_WIDTH, RATE_WIDTH, rowHeight, TROPHY_WIDTH, type TableColumn } from "./columns";

const COLUMNS: readonly TableColumn[] = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "tier", title: "티어", width: 44, align: "center" },
  { key: "role", title: "역할", width: 64, align: "start" },
  { key: "winRate", title: "승률", width: RATE_WIDTH },
  { key: "battles", title: "전투", width: 88 },
];

const cell = (index: number, scale = 1) => StyleSheet.flatten(cellStyle(COLUMNS, index, scale));

test("56 열은 배율 1.3 에서 65", () => {
  expect([columnWidth(RATE_WIDTH, 1), columnWidth(RATE_WIDTH, 1.3)]).toEqual([56, 65]);
});

test("숫자 뒤에 선 승률 열은 1배에서 56 그대로고, 1.3배에서 100.0% 가 드는 73", () => {
  expect([columnWidth(RATE_AFTER_NUMBER_WIDTH, 1), columnWidth(RATE_AFTER_NUMBER_WIDTH, 1.3)]).toEqual([56, 73]);
});

test("끝에 선 승률 열은 1배에서 64, 1.3배에서 73", () => {
  expect([columnWidth(LAST_RATE_WIDTH, 1), columnWidth(LAST_RATE_WIDTH, 1.3)]).toEqual([64, 73]);
});

test("끝에 선 승률과 전체 대비 열은 1배에서 122, 1.3배에서 155", () => {
  expect([columnWidth(LAST_RATE_DIFF_WIDTH, 1), columnWidth(LAST_RATE_DIFF_WIDTH, 1.3)]).toEqual([122, 155]);
});

test("끝에 선 전투 수 열은 1배에서 88, 1.3배에서 101", () => {
  expect([columnWidth(LAST_BATTLES_WIDTH, 1), columnWidth(LAST_BATTLES_WIDTH, 1.3)]).toEqual([88, 101]);
});

test("트로피 열은 1배에서 92, 1.3배에서 109", () => {
  expect([columnWidth(TROPHY_WIDTH, 1), columnWidth(TROPHY_WIDTH, 1.3)]).toEqual([92, 109]);
});

test("평균 순위의 열이 1.3배에서 제목만큼 넓다", () => {
  expect([columnWidth(AVERAGE_RANK_WIDTH, 1), columnWidth(AVERAGE_RANK_WIDTH, 1.3)]).toEqual([80, 83]);
});

test("끝에 선 평균 순위 열은 1배에서 96, 1.3배에서 111", () => {
  expect([columnWidth(LAST_AVERAGE_RANK_WIDTH, 1), columnWidth(LAST_AVERAGE_RANK_WIDTH, 1.3)]).toEqual([96, 111]);
});

test("숫자로 적은 폭은 배율을 따르지 않는다", () => {
  expect([columnWidth(44, 1), columnWidth(44, 1.3)]).toEqual([44, 44]);
});

test("줄 높이는 1배에서 48, 1.3배에서 52", () => {
  expect([rowHeight(1), rowHeight(1.3)]).toEqual([48, 52]);
});

test("오른쪽 맞춤 칸은 앞 칸으로 12 번지고, 차지하는 폭은 열의 폭 그대로다", () => {
  expect(cell(3)).toMatchObject({ width: 68, marginLeft: -12, alignItems: "flex-end", paddingLeft: 0, paddingRight: 4 });
  expect(cell(3, 1.3)).toMatchObject({ width: 77, marginLeft: -12 });
  expect(cell(4)).toMatchObject({ width: 100, marginLeft: -12, paddingRight: 12 });
});

// 비우지 않으면 물음표가 표 밖으로 나가고, 누르는 자리가 화면 끝에서 잘린다
test("물음표가 있는 끝 칸은 물음표를 걸 32 를 오른쪽에 비운다", () => {
  const columns: readonly TableColumn[] = [COLUMNS[0]!, { key: "averageRank", title: "평균 순위", width: LAST_AVERAGE_RANK_WIDTH, description: "평균이에요" }];
  expect(StyleSheet.flatten(cellStyle(columns, 1, 1))).toMatchObject({ width: 108, marginLeft: -12, paddingRight: 32 });
  expect(StyleSheet.flatten(cellStyle([...columns, COLUMNS[4]!], 1, 1))).toMatchObject({ paddingRight: 4 });
});

test("번진 칸은 앞 칸의 버튼을 가리지 않게 제 안의 것만 누름을 받는다", () => {
  expect(COLUMNS.map((_, i) => cell(i)?.pointerEvents)).toEqual(COLUMNS.map(() => "box-none"));
});

test("이름 칸은 남는 폭을 다 쓰고 왼쪽 12 · 오른쪽 4 를 비운다", () => {
  expect(cell(0)).toMatchObject({ flex: 1, minWidth: 0, alignItems: "flex-start", paddingLeft: 12, paddingRight: 4 });
});

test("가운데 칸은 여백이 없고, 앞에 다른 칸이 있는 왼쪽 맞춤 칸은 왼쪽 8 을 비운다", () => {
  expect(cell(1)).toMatchObject({ width: 44, alignItems: "center", paddingLeft: 0, paddingRight: 0 });
  expect(cell(2)).toMatchObject({ width: 64, alignItems: "flex-start", paddingLeft: 8, paddingRight: 4 });
});
