import type { Ref } from "react";
import { Text as NativeText, type HostInstance, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { useFontScale } from "./fontScale";
import { useColors, type ColorName } from "./Surface";
import { textStyles } from "./tokens";

const FAMILY = "ImstarggSans";

export type TextType = keyof typeof textStyles;

type Props = Omit<TextProps, "style" | "numberOfLines" | "ellipsizeMode" | "allowFontScaling" | "maxFontSizeMultiplier"> & {
  type: TextType;
  color?: ColorName;
  /** 티어 · 희귀도 · 모드의 글자색처럼 이름이 없는 값. color 보다 앞선다. */
  ink?: string;
  align?: "center" | "right";
  /** 링크의 글자에 긋는다. */
  underline?: boolean;
  /** 이만큼만 보이고 끝을 … 로 줄인다. 없으면 모두 보인다. */
  lines?: number;
  /** 배지와 얼굴의 첫 글자처럼 칸이 고정이라 배율을 곱하지 않는다. */
  fixed?: boolean;
  /** 칸이 좁아 이 배율까지만 커진다. 1 보다 작아지지는 않는다. */
  maxScale?: number;
  ref?: Ref<HostInstance>;
  /** 자리(여백 · 늘어나기)만 준다. 글자 모양은 type 이 정한다. */
  style?: StyleProp<ViewStyle>;
};

/** 글자 묶음에 글꼴과 배율을 입힌 스타일. */
export function textStyle(type: TextType, scale: number): TextStyle {
  const { fontSize, lineHeight, fontWeight, letterSpacing } = textStyles[type];
  return {
    fontFamily: FAMILY,
    fontWeight,
    fontVariant: ["tabular-nums"],
    // 아랍어로 시작하는 이름이 행의 오른쪽 끝에 붙지 않게 한다
    writingDirection: "ltr",
    fontSize: fontSize * scale,
    lineHeight: lineHeight * scale,
    letterSpacing: letterSpacing * scale,
  };
}

/** 기기의 자동 확대는 크기마다 비율이 달라 끄고, 숫자 열의 폭과 같은 배율을 곱한다. */
export function Text({ type, color = "ink", ink, align, underline, lines, fixed, maxScale = Infinity, style, ...rest }: Props) {
  const scale = useFontScale();
  const colors = useColors();
  return (
    <NativeText
      {...rest}
      allowFontScaling={false}
      numberOfLines={lines}
      ellipsizeMode="tail"
      style={[textStyle(type, fixed ? 1 : Math.min(scale, Math.max(1, maxScale))), { color: ink ?? colors[color], textAlign: align, textDecorationLine: underline ? "underline" : undefined }, style]}
    />
  );
}
