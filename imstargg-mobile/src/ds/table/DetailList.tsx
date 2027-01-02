import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { MetricDescription } from "~/ds/MetricDescription";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { useValueColor } from "./cells";

type DetailItem = {
  term: string;
  /** 이름 뒤의 물음표에 뜨는 뜻. */
  description?: string;
  /** 두 칸을 다 쓴다. */
  full?: boolean;
  /** 글이면 값으로 쓰고, 아니면 그대로 놓는다. */
  value: ReactNode;
};

/** 펼친 줄에 보이는 숨은 열의 값. 한 줄에 둘씩 놓는다. */
export function DetailList({ items }: { items: readonly DetailItem[] }) {
  const color = useValueColor();
  const stacked = items.some(({ description }, i) => description && items[i + 2]?.description);
  return (
    <View style={[styles.list, stacked && styles.stacked]}>
      {items.map(({ term, description, full, value }, i) => (
        // 이름은 겹칠 수 있다
        <View key={i} collapsable={false} style={full ? styles.full : styles.half}>
          <View style={styles.term}>
            <Text type="label" color="ink-2">{term}</Text>
            {description ? <MetricDescription metric={term} text={description} /> : null}
          </View>
          {typeof value === "string" ? <Text type="body-compact-strong" color={color}>{value}</Text> : value}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: "row", flexWrap: "wrap", gap: space[8] },
  // 물음표가 위아래로 이어지면 넓힌 누르는 범위가 겹치지 않게 벌린다
  stacked: { rowGap: space[12] },
  // 한 줄에 셋은 들지 않고, 둘이 남는 폭을 똑같이 나눈다
  half: { flexBasis: "40%", flexGrow: 1 },
  full: { flexBasis: "100%" },
  term: { flexDirection: "row", alignItems: "center" },
});
