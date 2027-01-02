import { placeHorizontally, placeVertically, type Anchor } from "./place";

const insets = { top: 40, bottom: 24 };
/** 412 × 915 인 화면에서 누른 높이 44 의 컨트롤. */
const at = ({ x = 16, y = 104, width = 152 }: { x?: number; y?: number; width?: number }): Anchor => ({
  box: { x, y, width, height: 44 },
  area: { width: 412, height: 915 },
});

test("아래에 다 들면 4 아래에 둔다", () => {
  expect(placeVertically(at({ y: 104 }), insets, 398)).toEqual({ style: { top: 152 }, room: 723 });
});

test("아래가 모자라면 위로 4 띄워 둔다", () => {
  expect(placeVertically(at({ y: 664 }), insets, 398)).toEqual({ style: { bottom: 255 }, room: 604 });
});

test("아래에 꼭 맞으면 아래, 1 이라도 모자라면 위다", () => {
  const { room } = placeVertically(at({ y: 664 }), insets, 0);
  expect(placeVertically(at({ y: 664 }), insets, room).style).toEqual({ top: 712 });
  expect(placeVertically(at({ y: 664 }), insets, room + 1).style).toEqual({ bottom: 255 });
});

test("어느 쪽에도 다 들지 않으면 넓은 쪽에 두고 그쪽의 `room` 을 준다", () => {
  expect(placeVertically(at({ y: 300 }), insets, 800)).toEqual({ style: { top: 348 }, room: 527 });
  expect(placeVertically(at({ y: 600 }), insets, 800)).toEqual({ style: { bottom: 319 }, room: 540 });
});

test("왼쪽에 맞추고, 오른쪽 끝에서는 오른쪽에 맞춘다", () => {
  expect(placeHorizontally(at({ x: 40 }), 200)).toEqual({ atEnd: false, offset: 24 });
  expect(placeHorizontally(at({ x: 249, width: 131 }), 200)).toEqual({ atEnd: true, offset: 16 });
});

test("옆으로 밀려 화면 밖에 걸친 컨트롤에서도 화면 끝에서 16 을 띄운다", () => {
  expect(placeHorizontally(at({ x: -30 }), 200)).toEqual({ atEnd: false, offset: 0 });
  expect(placeHorizontally(at({ x: 330 }), 200)).toEqual({ atEnd: true, offset: 0 });
});
