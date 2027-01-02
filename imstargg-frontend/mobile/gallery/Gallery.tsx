import { useLocalSearchParams } from "expo-router";
import { Fragment } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "~/ds/Text";
import { colors, space } from "~/ds/tokens";
import { SPECIMENS } from "./specimens";

/** 부품을 상태마다 늘어놓는다. `/` 는 모두, `/<부품>` 은 하나. testID 는 scripts/check-bundle.mjs 도 찾는다. */
export function Gallery() {
  const { part } = useLocalSearchParams<{ part?: string }>();
  return (
    <ScrollView testID="parts-gallery" style={styles.page} contentContainerStyle={styles.content}>
      {Object.entries(SPECIMENS)
        .filter(([name]) => !part || name === part)
        .map(([name, states]) => (
          <Fragment key={name}>
            <Text type="title-section" role="heading">{name}</Text>
            {Object.entries(states).map(([state, node]) => (
              <View key={state} style={styles.row}>
                <Text type="caption" color="ink-3">{state}</Text>
                <View testID={`${name}/${state}`} style={styles.specimen}>{node}</View>
              </View>
            ))}
          </Fragment>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space[16], gap: space[12] },
  row: { gap: space[4] },
  specimen: { alignItems: "flex-start" },
});
