import { powerFits } from "./ownedColumns";

// 화면의 좌우 16 을 뺀 것이 표의 폭이다
test.each([
  [340, 1, false],
  [360, 1, true],
  [360, 1.1, false],
  [375, 1.1, true],
  [375, 1.15, false],
  // 안드로이드는 글자 크기를 px 로 올림한다. 남는 폭이 1 이 안 되면 파워가 붙은 글의 끝이 줄어든다
  [384, 1.2, false],
  [384, 1.3, false],
  [393, 1.3, false],
  [402, 1.3, true],
  [412, 1.3, true],
])("파워와 트로피가 함께 드는 폭과 배율: 화면 %d · 글자 %d배면 %s", (screenWidth, scale, fits) => {
  expect(powerFits(screenWidth - 32, scale)).toBe(fits);
});
