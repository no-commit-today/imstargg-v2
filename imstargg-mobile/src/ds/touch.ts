import { Platform, type Insets } from "react-native";

/** 누르는 범위의 최소 한 변. */
export const TOUCH_MIN = Platform.OS === "ios" ? 44 : 48;

type Size = { width?: number; height: number };

/** 보이는 크기는 두고 닿는 범위만 넓히는 hitSlop. 폭을 적지 않으면 이미 넉넉한 것이다. */
export function touchSlop({ width = TOUCH_MIN, height }: Size): Insets | undefined {
  const aside = Math.max(0, (TOUCH_MIN - width) / 2);
  const down = Math.max(0, (TOUCH_MIN - height) / 2);
  return aside || down ? { top: down, right: aside, bottom: down, left: aside } : undefined;
}

/**
 * 표의 머리칸에 둔 것의 hitSlop. 아래로 넓힌 것은 첫 줄이, 헤더 밑에 붙었을 때 위로 넓힌 것은 헤더가 덮으므로
 * 모자란 높이를 위와 아래에 모두 더한다.
 */
export function headSlop(size: Size): Insets | undefined {
  const slop = touchSlop(size);
  const down = Math.max(0, TOUCH_MIN - size.height);
  return slop && { ...slop, top: down, bottom: down };
}
