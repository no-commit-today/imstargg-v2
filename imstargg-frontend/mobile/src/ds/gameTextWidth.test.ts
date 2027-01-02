import { fitGameText, gameTextWidth } from "./gameTextWidth";

test("한글 · 숫자 · 빈칸의 폭을 글꼴의 값으로 더한다", () => {
  expect(gameTextWidth("콜트")).toBeCloseTo(0.96 * 2);
  expect(gameTextWidth("5대5 녹아웃")).toBeCloseTo(0.589 * 2 + 0.96 * 4 + 0.3);
});

test("넘치는 이름은 말줄임하고 들어가는 이름은 그대로다", () => {
  // 폭 360 인 화면의 이벤트 카드에서 모드 이름의 자리는 70, 글자는 12 다
  expect(fitGameText("솔로 쇼다운", 70 / 12)).toBe("솔로 쇼다운");
  expect(fitGameText("5대5 클린 아웃", 70 / 12)).toBe("5대5 클린 …");
  expect(fitGameText("콜트", 0)).toBe("…");
});
