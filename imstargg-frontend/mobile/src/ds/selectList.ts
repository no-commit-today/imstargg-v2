import { space } from "./tokens";

/** 창의 위아래 테두리. */
export const BORDER = 2;
/** 목록의 안쪽 여백. */
export const PAD = space[6];
/** 다 보이는 가장 긴 목록. */
const FULL_ROWS = 8;

/** 목록 창의 높이. 다 보일 수 없으면 끝 줄을 반만 보여 아래에 더 있음을 알린다. `room` 은 창이 쓸 수 있는 높이다. */
export function listHeight(count: number, row: number, room = Infinity): number {
  const full = BORDER + PAD * 2 + row * count;
  if (count <= FULL_ROWS && full <= room) return full;
  const whole = Math.min(FULL_ROWS - 1, Math.floor((room - PAD) / row - 0.5));
  return Math.min(full, PAD + row * (Math.max(1, whole) + 0.5));
}

/** 맨 위에 올 줄. 고른 줄이 처음부터 보이면 첫 줄이고, 아니면 고른 줄이 가운데쯤 오는 줄이다. */
export function firstRow(selected: number, count: number, row: number, height: number): number {
  const visible = Math.floor((height - PAD) / row);
  return selected < visible ? 0 : Math.min(selected - Math.floor(visible / 2), count - visible);
}
