import { createContext, use, type ReactNode } from "react";
import { useDeviceFontScale } from "./deviceFontScale";

/** 넘침을 확인한 배율의 끝. 기기에서 더 키워도 글자는 여기까지만 커진다. */
export const MAX_FONT_SCALE = 1.3;

const FontScaleContext = createContext(1);

export function FontScaleProvider({ children }: { children: ReactNode }) {
  const scale = Math.min(Math.max(useDeviceFontScale(), 1), MAX_FONT_SCALE);
  return <FontScaleContext value={scale}>{children}</FontScaleContext>;
}

/** 기기의 글자 크기 설정(1 ~ 1.3). 글자 · 숫자 열의 폭 · 덩어리의 높이에 같은 값을 곱한다. */
export const useFontScale = () => use(FontScaleContext);
