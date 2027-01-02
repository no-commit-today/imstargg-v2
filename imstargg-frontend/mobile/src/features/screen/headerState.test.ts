import { INITIAL_HEADER, nextHeaderState } from "./headerState";

/** 스크롤이 이 자리들을 차례로 지난 뒤 숨었는가. 내용 2000 · 화면 800 이라 맨 아래는 1200 이다. */
const hiddenAfter = (...path: number[]) =>
  path.reduce((state, y) => nextHeaderState(state, { contentOffset: { y }, contentSize: { height: 2000 }, layoutMeasurement: { height: 800 } }), INITIAL_HEADER).hidden;

test("47 을 내리면 남고 49 를 내리면 숨는다", () => {
  expect(hiddenAfter(47)).toBe(false);
  expect(hiddenAfter(48)).toBe(false);
  expect(hiddenAfter(49)).toBe(true);
  // 이어서 내린 것은 더하고, 올렸다 내리면 방향을 바꾼 자리부터 센다
  expect(hiddenAfter(20, 40, 49)).toBe(true);
  expect(hiddenAfter(300, 280, 328)).toBe(false);
  expect(hiddenAfter(300, 280, 329)).toBe(true);
});

test("숨은 뒤 8 을 올리면 나온다", () => {
  expect(hiddenAfter(300, 293)).toBe(true);
  expect(hiddenAfter(300, 292)).toBe(false);
  expect(hiddenAfter(300, 296, 292)).toBe(false);
  expect(hiddenAfter(300, 296, 310, 303)).toBe(true);
});

test("맨 위 48 안에서는 늘 보인다", () => {
  expect(hiddenAfter(50, 48)).toBe(false);
  expect(hiddenAfter(50, 49)).toBe(true);
});

test("맨 아래에서 튕겨도 나오지 않는다", () => {
  expect(hiddenAfter(1200, 1260, 1200)).toBe(true);
  expect(hiddenAfter(1200, 1260, 1192)).toBe(false);
});

test("화면보다 짧은 내용은 숨기지 않는다", () => {
  const bounced = nextHeaderState(INITIAL_HEADER, { contentOffset: { y: 60 }, contentSize: { height: 500 }, layoutMeasurement: { height: 800 } });
  expect(bounced.hidden).toBe(false);
});
