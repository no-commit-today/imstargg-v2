import { space } from "~/ds/tokens";

/** 뿌리(화면 전체) 안에서 잰 자리. */
export type Box = { x: number; y: number; width: number; height: number };
/** 누른 자리와 그때의 뿌리 크기. */
export type Anchor = { box: Box; area: { width: number; height: number } };

/** 창과 화면 끝(상태 줄 · 제스처 막대를 뺀 자리) 사이. */
export const EDGE = space[16];
/** 누른 자리와 창 사이. */
const GAP = space[4];

/** 위아래: 아래에 둔다. 아래에 다 들지 않고 위가 더 넓으면 위에 둔다. `room` 은 그쪽에 남은 높이다. */
export function placeVertically({ box, area }: Anchor, insets: { top: number; bottom: number }, height: number) {
  const under = box.y + box.height + GAP;
  const below = area.height - insets.bottom - EDGE - under;
  const above = box.y - GAP - (insets.top + EDGE);
  return height <= below || below >= above
    ? { style: { top: under }, room: below }
    : { style: { bottom: area.height - box.y + GAP }, room: above };
}

/** 좌우: 누른 자리의 왼쪽 끝에 맞춘다. 이 폭이 화면 끝을 넘으면 오른쪽 끝에 맞춘다. `offset` 은 그쪽 화면 끝의 여백에서 더 띄울 폭이다. */
export function placeHorizontally({ box, area }: Anchor, width: number) {
  const atEnd = box.x + width > area.width - EDGE;
  return { atEnd, offset: Math.max(0, atEnd ? area.width - EDGE - (box.x + box.width) : box.x - EDGE) };
}
