import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";

/** 울트라 전설의 바탕에 흐르는 물결. 칸의 높이에 아홉 줄, 오른쪽 아래에 맞춘다. '움직임 줄이기' 면 첫 장에 멈춘다. */
export function UltraWave() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => undefined);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => subscription.remove();
  }, []);
  return (
    <Image
      key={String(still)} // autoplay 는 그림을 읽을 때만 본다
      source={require("../../assets/ultra_wave.webp")}
      contentFit="cover"
      contentPosition="right bottom"
      autoplay={!still}
      style={StyleSheet.absoluteFill}
    />
  );
}
