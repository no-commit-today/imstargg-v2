import { useState } from "react";
import { StyleSheet, Text as NativeText, View } from "react-native";
import Svg, { Text as SvgText } from "react-native-svg";
import { useFontScale } from "./fontScale";
import { fitGameText, gameTextWidth } from "./gameTextWidth";
import { colors, textStyles } from "./tokens";

const FAMILY = "KoBrawlGothic40";
/** 외곽선은 글자 뒤에 칠해 바깥 절반만 보인다. shadow 는 아래로 옮긴 거리다. */
const SIZES = {
  name: { ...textStyles["game-name"], baseline: 18, stroke: 3.2, shadow: 2 },
  band: { ...textStyles["game-mode"], baseline: 10, stroke: 2, shadow: 1 },
};

/** 폭을 준 이름은 이 크기까지 줄여 온전히 보인다. */
const SMALLEST = 13;

type Props = {
  /** name 은 브롤러 머리의 이름, band 는 모드 띠의 모드 이름. 다른 자리에는 쓰지 않는다. */
  size: keyof typeof SIZES;
  /** 글이 쓸 폭. 주면 재지 않고 처음부터 그 폭에 맞춰 글자를 줄인다. 없으면 놓인 자리를 재어 끝만 줄인다. */
  width?: number;
  children: string;
};

/** 게임 결 글자: 흰 글자에 검은 외곽선과 아래 그림자. 한 줄이고 넘치면 끝을 줄인다. */
export function GameText({ size, width, children }: Props) {
  const scale = useFontScale();
  const [measured, setMeasured] = useState(Infinity);
  const room = width ?? measured;
  const { fontSize, lineHeight, baseline, stroke, shadow } = SIZES[size];
  const fit = width === undefined ? scale : Math.min(scale, Math.max(SMALLEST / fontSize, width / (gameTextWidth(children) * fontSize)));
  const font = { fontFamily: FAMILY, fontSize: fontSize * fit };
  // 글자가 줄어도 줄의 높이는 그대로라 아래가 움직이지 않는다. 글자는 줄의 가운데를 지킨다
  const line = lineHeight * scale;
  const y = line / 2 + (baseline - lineHeight / 2) * fit;
  // 외곽선이 잘리지 않을 자리. 정수라야 글자가 반 픽셀 밀리지 않는다
  const pad = Math.ceil((stroke * fit) / 2);
  // 브라우저는 잰 폭을 정수로 반올림해 준다. 1 을 봐준다
  const shown = fitGameText(children, (room + 1) / font.fontSize);
  // 한 굵기뿐인 글꼴이다. fontWeight 를 주면 가짜로 굵어진다
  const letters = { ...font, x: pad, y };
  return (
    <View style={[styles.box, { paddingHorizontal: pad, marginHorizontal: -pad }]}>
      <NativeText
        role={size === "name" ? "heading" : undefined}
        allowFontScaling={false}
        numberOfLines={1}
        ellipsizeMode="tail"
        onLayout={width === undefined ? (event) => setMeasured(event.nativeEvent.layout.width) : undefined}
        style={[styles.reader, font, { lineHeight: line }]}
      >
        {children}
      </NativeText>
      <Svg aria-hidden style={styles.art} width={Math.ceil(gameTextWidth(shown) * font.fontSize) + pad * 2} height={line}>
        <SvgText {...letters} y={y + shadow * fit} fill={colors["game-stroke"]}>{shown}</SvgText>
        <SvgText {...letters} fill={colors["game-stroke"]} stroke={colors["game-stroke"]} strokeWidth={stroke * fit}>{shown}</SvgText>
        <SvgText {...letters} fill={colors["game-ink"]}>{shown}</SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexShrink: 1, overflow: "hidden" },
  /** 자리를 잡고 읽히는 글자. 보이는 것은 위에 겹친 그림이다. 투명도 0 이면 안드로이드가 읽지 않으므로 색만 뺀다. */
  reader: { color: "transparent" },
  art: { position: "absolute", top: 0, left: 0 },
});
