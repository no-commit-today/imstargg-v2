import { StyleSheet, View } from "react-native";
import { useFontScale } from "./fontScale";
import { GameImage } from "./GameImage";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { radius, space } from "./tokens";

const HEIGHT = 20;

type Props = {
  children: string;
  /** 글자 앞의 게임 그림. */
  image?: string | null;
};

/** 전투의 유형이나 이벤트의 상태를 알리는 작은 표시. 누르지 않는다. */
export function Chip({ children, image }: Props) {
  const height = HEIGHT * useFontScale();
  const backgroundColor = useColors()["control-bg"];
  return (
    <View style={[styles.chip, { height, backgroundColor }]}>
      <GameImage src={image} style={styles.image} />
      <Text type="label" color="ink-2">{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: space[4], paddingHorizontal: space[8], borderRadius: radius[6] },
  image: { width: 16, height: 16 },
});
