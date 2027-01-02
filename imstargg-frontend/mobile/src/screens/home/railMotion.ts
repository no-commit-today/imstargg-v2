/** 흐르는 줄의 셈. 자리는 줄이 왼쪽으로 간 거리(dp), 빠르기는 dp/ms 다. UI 스레드에서 돈다. */

/** 카드 하나가 지나가는 시간. */
const CARD_MS = 3500;
/** 이만큼 밀어야 미는 것이다. 그 안쪽은 카드를 누른 것이다. */
const DRAG_FROM = 5;
/** 놓은 빠르기와 제 빠르기의 차이가 1/e 로 줄기까지. */
const GLIDE_DECAY = 325;
/** 제 빠르기와 이보다 다르면 아직 미끄러지는 줄이다. */
const GLIDING = 0.1;
/** 뒤에 있다가 돌아온 첫 프레임이 줄을 한꺼번에 밀지 않게 한다. */
const LONGEST_FRAME = 64;

export interface Rail {
  /** 줄이 왼쪽으로 간 거리. */
  x: number;
  /** 지금 빠르기에서 제 빠르기를 뺀 것. */
  extra: number;
  /** `extra` 가 1/e 로 줄기까지의 시간. */
  decay: number;
}

export interface Lap {
  /** 카드 한 벌의 폭. 끝의 사이까지다. */
  width: number;
  count: number;
  /** 첫 카드 앞의 여백. */
  start: number;
}

/** 민 쪽. 아직 모르면 null 이다. 옆으로 더 간 것은 비스듬해도 가로다. */
export function axisOf(aside: number, down: number): "x" | "y" | null {
  "worklet";
  if (Math.max(aside, down) < DRAG_FROM) return null;
  return down >= aside ? "y" : "x";
}

/** 줄이 저절로 흐르는 빠르기. */
export function ownSpeed({ width, count }: Lap): number {
  "worklet";
  return width / (count * CARD_MS);
}

/** 같은 카드가 두 벌이라 한 바퀴를 넘은 자리는 처음과 같아 보인다. 왼쪽 끝에 걸친 카드가 사라지지 않게 여백만큼 더 가서 감는다. */
export function wrap(x: number, { width, start }: Lap): number {
  "worklet";
  return ((((x - start) % width) + width) % width) + start;
}

/** 줄이 놓일 자리. 첫 카드가 처음 여백을 다 지나기 전에는 감지 않는다. 감으면 비어 있던 여백에 마지막 카드가 나타난다. */
export function place(x: number, lap: Lap): number {
  "worklet";
  return x >= 0 && x < lap.start ? x : wrap(x, lap);
}

/** `ms` 뒤의 줄. */
export function flow(rail: Rail, ms: number, lap: Lap): Rail {
  "worklet";
  const time = Math.min(ms, LONGEST_FRAME);
  const left = Math.exp(-time / rail.decay);
  const x = rail.x + ownSpeed(lap) * time + rail.extra * rail.decay * (1 - left);
  // 이미 떠난 줄이 뒤로 미끄러져 처음 여백에 들어온 것은 감는다. 그 자리의 왼쪽에는 마지막 카드가 있다
  return { ...rail, x: rail.x < lap.start ? place(x, lap) : wrap(x, lap), extra: rail.extra * left };
}

/** 손을 뗐다. `speed` 는 줄이 왼쪽으로 가던 빠르기다. 세게 밀어도 `room`(보이는 폭)까지만 미끄러진다. */
export function release(rail: Rail, speed: number, lap: Lap, room: number): Rail {
  "worklet";
  const extra = speed - ownSpeed(lap);
  return { ...rail, extra, decay: Math.min(GLIDE_DECAY, room / Math.abs(extra)) };
}

export function isGliding({ extra }: Rail): boolean {
  "worklet";
  return Math.abs(extra) > GLIDING;
}
