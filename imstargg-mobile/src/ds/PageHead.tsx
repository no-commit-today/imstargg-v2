import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { space } from "./tokens";

type Props = { title: string; description: string };

/** 목록의 머리. 제목과, 무엇을 볼 수 있는지 한 줄이다. 위아래 여백은 화면이 준다. */
export function PageHead({ title, description }: Props): ReactNode {
  return (
    <View style={styles.head}>
      <Text type="title-2" role="heading">{title}</Text>
      <Text type="data" color="ink-2">{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ head: { gap: space[2] } });
