import type { ReactNode, Ref } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { useFontScale } from "~/ds/fontScale";
import { Icon } from "~/ds/Icon";
import { Reveal, Turn } from "~/ds/motion";
import { Surface, useColors } from "~/ds/Surface";
import { colors, radius, sizes, space } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { DimContext } from "./cells";
import { cellStyle, rowHeight, type TableColumn } from "./columns";

const SIZE = sizes["control-h"];

type Expand = {
  open: boolean;
  /** 펼침 단추의 이름(「콜트 더 보기」). */
  label: string;
  onToggle: () => void;
  /** 펼치면 줄 아래에 보이는 것. */
  detail: ReactNode;
};

type Props<K extends string> = {
  columns: readonly TableColumn<K>[];
  cells: Record<Exclude<K, "toggle">, ReactNode>;
  /** 줄 전체가 읽히는 한 문장. onPress 와 함께 준다. */
  label?: string;
  /** 줄 전체를 눌러 상세로 간다. 없으면 칸을 그대로 읽고 누른다. */
  onPress?: () => void;
  /**
   * 이름과 숫자를 흐리게 한다. 이번 시즌 전투가 없는 줄, 새 값을 기다리는 표다.
   * 받은 즉시 흐려진다. 새 값을 기다리는 표에는 머리의 띠처럼 useDelayed(busy, motion["delay-busy"]) 를 지난 값을 준다.
   */
  dim?: boolean;
  /** 표의 끝 줄이라 아래 모서리가 둥글다. */
  last?: boolean;
  /** 줄의 높이. 글자 배율을 곱한 값이다. 없으면 이름과 작은 줄이 드는 높이다. */
  height?: number;
  expand?: Expand;
  /** 줄을 덮는 누르는 면. 읽기 초점을 이 줄로 옮길 때 쓴다. onPress 가 있는 줄에만 있다. */
  ref?: Ref<HostInstance>;
};

/** 표의 한 줄. 누르는 면이 줄을 덮고, 펼침 단추는 그 위의 형제다. 면 안에 넣으면 읽기 도구가 단추를 고르지 못한다. */
export function TableRow<K extends string>({ columns, cells, label, onPress, dim = false, last = false, height, expand, ref }: Props<K>): ReactNode {
  const scale = useFontScale();
  const pressedBg = useColors()["surface-hover"];
  const covered = onPress !== undefined;
  const open = expand?.open ?? false;
  return (
    <Surface name="card">
      <DimContext value={dim}>
        <View style={[styles.surface, last && styles.last]}>
          <View style={[styles.row, { height: height ?? rowHeight(scale) }]}>
            {covered ? (
              <Pressable
                ref={ref}
                role="link"
                aria-label={label}
                onPress={onPress}
                style={({ pressed }) => [StyleSheet.absoluteFill, last && !open && styles.last, pressed && { backgroundColor: pressedBg }]}
              />
            ) : null}
            {columns.map((column, i) =>
              column.key === "toggle" ? (
                <View key={column.key} style={styles.toggle}>{expand ? <Toggle {...expand} /> : null}</View>
              ) : (
                <View
                  key={column.key}
                  aria-hidden={covered}
                  collapsable={false}
                  style={[cellStyle(columns, i, scale), covered && styles.covered]}
                >
                  {cells[column.key as Exclude<K, "toggle">]}
                </View>
              ),
            )}
          </View>
          {expand && open ? (
            <View testID="row-detail" style={styles.detail}>
              <Reveal>{expand.detail}</Reveal>
            </View>
          ) : null}
        </View>
      </DimContext>
    </Surface>
  );
}

function Toggle({ open, label, onToggle }: Expand) {
  return (
    <Pressable role="button" aria-label={label} aria-expanded={open} onPress={onToggle} hitSlop={touchSlop({ width: SIZE, height: SIZE })} style={styles.toggle}>
      {({ pressed }) => (
        <Turn on={open}>
          <Icon name="chevron-down" color={colors[pressed ? "ink" : "ink-2"]} />
        </Turn>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: { backgroundColor: colors.surface },
  last: { borderBottomLeftRadius: radius[16], borderBottomRightRadius: radius[16] },
  row: { flexDirection: "row", alignItems: "center" },
  covered: { pointerEvents: "none" },
  toggle: { alignItems: "center", justifyContent: "center", width: SIZE, height: SIZE },
  detail: { paddingTop: space[4], paddingHorizontal: space[12], paddingBottom: space[16] },
});
