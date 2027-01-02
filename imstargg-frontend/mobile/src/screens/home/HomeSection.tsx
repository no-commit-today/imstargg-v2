import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "~/ds/Button";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { useOpenMenu } from "~/features/screen/useOpenMenu";

type Props = { title: string; more: string; href: Href; children: ReactNode };

/** 홈의 묶음: 제목과 목록으로 가는 버튼 한 줄, 그 아래에 카드 한 벌. */
export function HomeSection({ title, more, href, children }: Props) {
  const openMenu = useOpenMenu();
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text type="title-section" role="heading" style={styles.title}>{title}</Text>
        <Button variant="text" role="link" onPress={() => openMenu(href)}>{more}</Button>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[8] },
  // 버튼의 안쪽 여백만큼 내밀어 글자 끝을 카드 끝에 맞춘다
  head: { flexDirection: "row", alignItems: "center", gap: space[8], marginRight: -space[12] },
  title: { flex: 1 },
});
