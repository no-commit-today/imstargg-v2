import { brawlerColumns, pickRateFits } from "./brawlerColumns";

// 화면의 좌우 16 을 뺀 것이 표의 폭이다
test.each([
  [345, 1, false],
  [346, 1, true],
  [360, 1, true],
  [356, 1.15, false],
  [357, 1.15, true],
  [360, 1.2, false],
  [374, 1.3, false],
  [375, 1.3, true],
  [412, 1.3, true],
])("세 글자 이름이 드는 폭에서만 픽률 열이 있다: 화면 %d · 글자 %d배면 %s", (screenWidth, scale, fits) => {
  const showPickRate = pickRateFits(screenWidth - 32, scale);
  expect(showPickRate).toBe(fits);
  expect(brawlerColumns(showPickRate).map(({ key }) => key)).toEqual(["name", "tier", "winRate", ...(fits ? ["pickRate"] : []), "toggle"]);
});

// 새 배열이면 표의 모든 줄이 다시 그려진다
test("열은 부를 때마다 같은 배열이다", () => {
  for (const showPickRate of [true, false]) expect(brawlerColumns(showPickRate)).toBe(brawlerColumns(showPickRate));
});
