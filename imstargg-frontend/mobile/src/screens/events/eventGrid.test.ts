import { cardWidth, columnsOf, GRID_GAP } from "./eventGrid";

/** 화면의 폭에서 좌우 여백을 뺀 카드의 자리. */
const roomOf = (screen: number) => screen - 32;

test.each([
  [412, 1, 3],
  [412, 1.3, 3],
  [360, 1, 3],
  [360, 1.3, 2],
  [320, 1, 2],
  [320, 1.3, 2],
  // 내용이 가장 넓은 화면
  [600, 1, 5],
])("폭과 배율마다 한 줄의 수: 폭 %d · %d배는 %d", (screen, scale, columns) => {
  expect(columnsOf(roomOf(screen), scale)).toBe(columns);
});

test("카드 하나도 들지 않는 폭이어도 하나는 놓는다", () => {
  expect(columnsOf(60, 1)).toBe(1);
});

test("카드는 사이를 뺀 폭을 똑같이 나눈다", () => {
  expect(cardWidth(380, 3)).toBeCloseTo(121.33, 1);
  expect(cardWidth(288, 2)).toBeCloseTo(140, 1);
});

// 기기는 폭을 32비트로 더하고, 조금이라도 넘으면 마지막 카드를 다음 줄로 보낸다
test("한 줄의 카드를 32비트로 더해도 폭을 넘지 않는다", () => {
  const f = Math.fround;
  const over: string[] = [];
  for (const density of [1.5, 1.875, 2, 2.625, 2.75, 3, 3.5]) {
    for (let px = Math.ceil(320 * density); px <= 632 * density; px += 1) {
      const room = roomOf(px / density);
      const columns = columnsOf(room, 1);
      const width = f(cardWidth(room, columns));
      let used = width;
      for (let i = 1; i < columns; i += 1) used = f(f(used + width) + GRID_GAP);
      if (used > f(f(px / density) - 32)) over.push(`${px} ÷ ${density}`);
    }
  }
  expect(over).toEqual([]);
});
