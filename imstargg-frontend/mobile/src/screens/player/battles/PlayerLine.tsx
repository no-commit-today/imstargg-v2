import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { BattlePlayer } from "@/domains/battle/model";
import { useFontScale } from "~/ds/fontScale";
import { Text } from "~/ds/Text";
import { colors, textStyles } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";

type Props = {
  /** 줄을 읽는 한 문장. 안의 글과 그림은 따로 읽지 않는다. */
  label: string;
  /** 지금 화면의 플레이어. 갈 곳이 없어 누르지 못한다. */
  me: boolean;
  onPress: () => void;
  /** 보이는 높이. 모자란 만큼 닿는 범위를 넓힌다. */
  height: number;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** 펼친 전투의 한 사람. 누르면 그 플레이어로 간다. */
export function PlayerLine({ label, me, onPress, height, style, children }: Props): ReactNode {
  if (me) return <View accessible aria-label={label} style={style}>{children}</View>;
  return (
    <Pressable role="link" aria-label={label} onPress={onPress} hitSlop={touchSlop({ height })} style={({ pressed }) => [style, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

/** 사람의 작은 줄('팸 · P11'). 좁으면 파워를 빼고 이름만 둔다. 함께 줄이면 'P11' 이 'P1…' 로 보인다. 읽는 문장에는 늘 있다. */
export function BrawlerPower({ brawler: { brawler, power } }: Pick<BattlePlayer, "brawler">): ReactNode {
  const height = textStyles.caption.lineHeight * useFontScale();
  return (
    // 들지 않는 파워는 보이지 않는 다음 줄로 내려간다
    <View style={[styles.brawler, { height }]}>
      {brawler ? <Text type="caption" color="ink-2" lines={1} style={styles.name}>{brawler.name}</Text> : null}
      {/* 한 줄로 묶은 글은 미리보기에서 앞의 빈칸이 사라져 붙는 빈칸을 쓴다 */}
      <Text type="caption" color="ink-2" lines={1}>{brawler ? `\u00a0· P${power}` : `P${power}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { backgroundColor: colors["surface-hover"] },
  brawler: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1, overflow: "hidden" },
  name: { flexShrink: 1 },
});
