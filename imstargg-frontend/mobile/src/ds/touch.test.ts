/** 최소 크기는 파일을 읽을 때 정해지므로 기기를 바꾼 뒤 다시 읽는다. */
function touchOn(os: "android" | "ios") {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  jest.replaceProperty((require("react-native") as typeof import("react-native")).Platform, "OS", os);
  return require("./touch") as typeof import("./touch");
  /* eslint-enable @typescript-eslint/no-require-imports */
}

test("안드로이드는 48 까지 넓힌다. 높이 44 는 위아래 2 다", () => {
  const { TOUCH_MIN, touchSlop } = touchOn("android");
  expect(TOUCH_MIN).toBe(48);
  expect(touchSlop({ height: 44 })).toEqual({ top: 2, right: 0, bottom: 2, left: 0 });
  expect(touchSlop({ width: 44, height: 36 })).toEqual({ top: 6, right: 2, bottom: 6, left: 2 });
});

test("iOS 는 44 라 높이 44 를 넓히지 않는다", () => {
  const { TOUCH_MIN, touchSlop } = touchOn("ios");
  expect(TOUCH_MIN).toBe(44);
  expect(touchSlop({ height: 44 })).toBeUndefined();
  expect(touchSlop({ height: 36 })).toEqual({ top: 4, right: 0, bottom: 4, left: 0 });
});

test("이미 넓은 것은 줄이지 않는다", () => {
  expect(touchOn("android").touchSlop({ width: 120, height: 56 })).toBeUndefined();
});

// 머리줄의 아래는 첫 줄이, 헤더 밑에 붙은 머리줄의 위는 헤더가 덮는다
test("표의 머리칸은 모자란 높이를 위와 아래에 모두 더한다", () => {
  const { headSlop } = touchOn("android");
  expect(headSlop({ width: 44, height: 44 })).toEqual({ top: 4, right: 2, bottom: 4, left: 2 });
  expect(headSlop({ height: 44 })).toEqual({ top: 4, right: 0, bottom: 4, left: 0 });
  expect(touchOn("ios").headSlop({ width: 44, height: 44 })).toBeUndefined();
});
