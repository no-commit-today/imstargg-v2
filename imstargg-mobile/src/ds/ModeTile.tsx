import { StyleSheet, View } from "react-native";
import { GameImage } from "./GameImage";
import { Text } from "./Text";
import { modeColors, radius, space } from "./tokens";

export type ModeKey = keyof typeof modeColors;

const SIZE = 24;

type Props = {
  /** 색을 정하지 않은 모드는 null 이다. */
  mode: ModeKey | null;
  iconUrl?: string | null;
  /** 옆에 적을 모드 이름. 이름이 이미 다른 줄에 있으면 비운다. */
  name?: string;
};

/** 게임 모드를 모드 색의 작은 칸과 그림으로 보인다. */
export function ModeTile({ mode, iconUrl, name }: Props) {
  return (
    <View style={styles.root}>
      <View style={[styles.tile, { backgroundColor: modeColors[mode ?? "other"].bg }]}>
        <GameImage src={iconUrl} style={styles.icon} />
      </View>
      {name ? <Text type="label" color="ink-2" lines={1} style={styles.name}>{name}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // 자리가 모자라면 이름만 줄고 칸은 그대로다
  root: { flexDirection: "row", alignItems: "center", gap: space[6], flexShrink: 1, minWidth: SIZE },
  tile: { alignItems: "center", justifyContent: "center", width: SIZE, height: SIZE, borderRadius: radius[6] },
  icon: { width: 18, height: 18 },
  name: { flexShrink: 1 },
});
