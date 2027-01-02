import { currentSection, landingY, sectionTops } from "./sections";

// 시안의 머리 286 과 절 셋. 첫 제목은 헤더 48 · 머리 · 목차 44 · 사이 24 아래에 있다
const TOPS = sectionTops(286, [832, 296, 856]);
/** 높이 875 인 틀에서 더 내릴 수 없는 자리. */
const END = 1687;

test("절의 자리는 앞의 것의 높이와 사이 24 를 더한 것이다", () => {
  expect(TOPS).toEqual([402, 1258, 1578]);
  expect(sectionTops(286, [700, 296, 856])).toEqual([402, 1126, 1446]);
});

test("누른 절은 헤더가 숨은 틀에서 목차 44 의 8 아래에 선다", () => {
  expect(TOPS.map(landingY)).toEqual([350, 1206, 1526]);
});

test("제목이 선을 지나면 그 절이 켜진다", () => {
  for (const [y, section] of [[0, 0], [305, 0], [306, 1], [1161, 1], [1162, 2], [1481, 2], [1482, 3], [END, 3]] as const) {
    expect([y, currentSection(TOPS, y, END)]).toEqual([y, section]);
  }
  // 누른 절이 선 자리에서는 그 절이다
  expect(TOPS.map((top) => currentSection(TOPS, landingY(top), END))).toEqual([1, 2, 3]);
});

test("끝까지 내리면 짧은 끝 절이 켜진다", () => {
  expect(currentSection(TOPS, 1398, 1400)).toBe(2);
  // 기기는 끝에서 1 이 안 되게 모자란 자리를 알리기도 한다
  for (const y of [1399.5, 1400, 1460]) expect(currentSection(TOPS, y, 1400)).toBe(3);
});

test("밀리지 않으면 첫 칸이다", () => {
  for (const endY of [0, -200]) expect(currentSection(TOPS, 0, endY)).toBe(0);
});
