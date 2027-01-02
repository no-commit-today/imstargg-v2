import { firstRow, listHeight } from "./selectList";

test("여덟 줄은 다 보이고 아홉 줄은 일곱 줄 반이다", () => {
  expect([listHeight(8, 48), listHeight(8, 44)]).toEqual([398, 366]);
  expect([listHeight(9, 48), listHeight(9, 44)]).toEqual([366, 336]);
  expect([listHeight(111, 48), listHeight(111, 44)]).toEqual([366, 336]);
});

test("자리가 모자라면 끝 줄이 반만 보이는 만큼 줄인다", () => {
  expect(listHeight(8, 48, 398)).toBe(398);
  expect(listHeight(8, 48, 397)).toBe(366);
  expect(listHeight(8, 48, 300)).toBe(270);
  expect(listHeight(111, 48, 300)).toBe(270);
});

test("자리가 거의 없어도 한 줄 반은 보이고, 다 보일 때보다 커지지 않는다", () => {
  expect(listHeight(8, 48, -44)).toBe(78);
  expect(listHeight(1, 48, -44)).toBe(62);
});

test("고른 줄이 처음부터 보이면 맨 위에서, 아니면 가운데쯤", () => {
  // 7.5 줄이 보이는 목록. 반만 보이는 줄은 보이지 않는 것으로 친다
  expect([0, 6, 7, 60].map((selected) => firstRow(selected, 111, 48, 366))).toEqual([0, 0, 4, 57]);
  // 다 보이는 목록은 밀지 않는다
  expect(firstRow(7, 8, 48, 398)).toBe(0);
});

test("끝의 줄을 골랐으면 목록의 끝에서 멈추고, 고른 것이 없으면 맨 위에서 연다", () => {
  expect(firstRow(110, 111, 48, 366)).toBe(104);
  expect(firstRow(-1, 111, 48, 366)).toBe(0);
});
