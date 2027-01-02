import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon } from "~/ds/Icon";
import { radius, tierColors } from "~/ds/tokens";

const SIZE = 18;

/** 스타플레이어. 티어 S 와 같은 어두운 칸에 노란 별이다. 읽는 말은 줄의 문장에 있다. */
export function StarPlayerMark(): ReactNode {
  return (
    <View testID="star-player" style={styles.box}>
      <View style={styles.plate} />
      {/* 감싸지 않으면 미리보기에서 기운 칸이 별을 덮는다 */}
      <View>
        <Icon name="star" size={12} color={tierColors.S.ink} filled />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", width: SIZE, height: SIZE },
  plate: { position: "absolute", top: 0, right: 1, bottom: 0, left: 1, borderRadius: radius[4], backgroundColor: tierColors.S.bg, transform: [{ skewX: "-8deg" }] },
});
