import { Platform, type Insets } from "react-native";

/** 누르는 범위의 최소 한 변. */
export const TOUCH_MIN = Platform.OS === "ios" ? 44 : 48;

/** 보이는 크기는 두고 닿는 범위만 넓히는 hitSlop. 폭을 적지 않으면 이미 넉넉한 것이다. */
export function touchSlop({ width = TOUCH_MIN, height }: { width?: number; height: number }): Insets | undefined {
  const aside = Math.max(0, (TOUCH_MIN - width) / 2);
  const down = Math.max(0, (TOUCH_MIN - height) / 2);
  return aside || down ? { top: down, right: aside, bottom: down, left: aside } : undefined;
}
