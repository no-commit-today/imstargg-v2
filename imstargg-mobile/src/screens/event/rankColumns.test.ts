import { AVERAGE_RANK_WIDTH, LAST_AVERAGE_RANK_WIDTH } from "~/ds/table/columns";
import { battlesFit, rankColumns } from "./rankColumns";

// 화면의 좌우 16 을 뺀 것이 표의 폭이다
test.each([
  [313, 1, false],
  [314, 1, true],
  [320, 1.1, true],
  [320, 1.15, false],
  [340, 1.3, false],
  [341, 1.3, true],
  [360, 1.3, true],
])("세 글자 이름이 드는 폭에서만 전투 열이 있다: 화면 %d · 글자 %d배면 %s", (screenWidth, scale, fits) => {
  const showBattles = battlesFit(screenWidth - 32, scale);
  expect(showBattles).toBe(fits);
  expect(rankColumns(showBattles).map(({ key }) => key)).toEqual(["name", "averageRank", ...(fits ? ["battleCount"] : [])]);
});

test("전투 열이 없으면 평균 순위가 끝 열의 폭이다", () => {
  expect([true, false].map((showBattles) => rankColumns(showBattles)[1]!.width)).toEqual([AVERAGE_RANK_WIDTH, LAST_AVERAGE_RANK_WIDTH]);
});

// 새 배열이면 표의 모든 줄이 다시 그려진다
test("열은 부를 때마다 같은 배열이다", () => {
  for (const showBattles of [true, false]) expect(rankColumns(showBattles)).toBe(rankColumns(showBattles));
});
