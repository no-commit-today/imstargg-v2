import { createContext, use, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";

/** 줄을 흐리게 하면 줄이 알린다. */
export const DimContext = createContext(false);

/** 표에 적는 값의 글자색. 흐린 줄에서는 물러난다. */
export const useValueColor = () => (use(DimContext) ? "ink-3" : "ink");

type NameCellProps = {
  /** 이름 앞의 얼굴이나 모드 그림. 이름이 옆에 있으므로 읽지 않는 것을 준다. */
  leading?: ReactNode;
  /** 글이면 표의 이름으로 쓰고, 아니면 그대로 놓는다. */
  name: ReactNode;
  /** 이름 아래의 작은 줄. 이름과 같은 규칙이다. */
  sub?: ReactNode;
};

/** 이름 칸. 넘치면 이름과 작은 줄의 끝을 줄인다. */
export function NameCell({ leading, name, sub }: NameCellProps) {
  const color = useValueColor();
  return (
    <View style={styles.name}>
      {leading}
      <View style={styles.texts}>
        {typeof name === "string" ? <Text type="body-compact-strong" color={color} lines={1}>{name}</Text> : name}
        {typeof sub === "string" ? <Text type="data" color="ink-3" lines={1}>{sub}</Text> : sub}
      </View>
    </View>
  );
}

/** 숫자 칸. strong 은 표에서 견주는 숫자(승률)다. */
export function NumberCell({ children, strong = false }: { children: string; strong?: boolean }) {
  return <Text type={strong ? "metric-xs" : "body-compact"} color={useValueColor()} lines={1}>{children}</Text>;
}

/** 없는 값. */
export function NoValue() {
  return <Text type="body-compact" color={useValueColor()} aria-label="기록 없음">–</Text>;
}

const styles = StyleSheet.create({
  name: { flexDirection: "row", alignItems: "center", alignSelf: "stretch", gap: space[8] },
  texts: { flex: 1, minWidth: 0 },
});
