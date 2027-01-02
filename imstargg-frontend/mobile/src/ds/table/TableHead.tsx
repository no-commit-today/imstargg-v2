import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { nextSortOrder, type SortOrder, type TableSort } from "@/lib/sort";
import { useFontScale } from "~/ds/fontScale";
import { Icon } from "~/ds/Icon";
import { MetricDescription } from "~/ds/MetricDescription";
import { Turn, useDelayed } from "~/ds/motion";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, motion, radius, sizes, space } from "~/ds/tokens";
import { headSlop, TOUCH_MIN } from "~/ds/touch";
import { alignOf, cellStyle, type TableColumn } from "./columns";

const SIZE = sizes["control-h"];
const ORDER_NAMES = { descending: "내림차순", ascending: "오름차순" } as const;

type Props<K extends string, S extends K> = {
  columns: readonly TableColumn<K>[];
  /** 정렬하는 열(S)만 담은 상태. sortable 인 열은 모두 S 에 든다. */
  sort?: TableSort<S>;
  onSort?: (next: TableSort<S>) => void;
  /** 거르기를 바꿔 새 값을 기다리는 동안 머리 아래에 띠가 선다. */
  busy?: boolean;
  /** 위 한 줄 아래에 붙은 모습. 모서리가 각지다. */
  stuck?: boolean;
};

/** 표의 머리줄. 표를 통째로 그리는 부품은 없고, 머리와 줄이 같은 열을 읽는다. */
export function TableHead<K extends string, S extends K = K>({ columns, sort, onSort, busy = false, stuck = false }: Props<K, S>): ReactNode {
  const scale = useFontScale();
  const waiting = useDelayed(busy, motion["delay-busy"]);
  return (
    <Surface name="card">
      {/* 안드로이드와 iOS 는 바탕뿐인 View 의 자식을 그 옆에 붙인다. 뷰로 남기지 않으면 올린 물음표 칸이 표의 줄 뒤로 옮겨진다 */}
      <View collapsable={false} style={[styles.head, !stuck && styles.first]}>
        {columns.map((column, i) => (
          <View key={column.key} style={[cellStyle(columns, i, scale), column.description && styles.above]}>
            {column.title ? (
              <View style={[styles.title, column.description && alignOf(column) === "end" && styles.hang]}>
                {column.sortable ? (
                  <SortButton
                    title={column.title}
                    align={alignOf(column)}
                    last={i === columns.length - 1}
                    order={sort?.key === column.key ? sort.order : null}
                    onSort={(order) => onSort?.({ key: column.key as S, order })}
                  />
                ) : (
                  <Text type="label" color="ink-3" lines={1}>{column.title}</Text>
                )}
                {column.description ? (
                  <MetricDescription metric={column.title} text={column.description} place={column.sortable ? "head-sort" : "head"} />
                ) : null}
              </View>
            ) : null}
          </View>
        ))}
        {waiting ? <View style={styles.busy} /> : null}
      </View>
    </Surface>
  );
}

type SortButtonProps = {
  title: string;
  align: ReturnType<typeof alignOf>;
  last: boolean;
  /** 이 열로 정렬하지 않으면 없다. */
  order: SortOrder | null;
  onSort: (next: SortOrder) => void;
};

function SortButton({ title, align, last, order, onSort }: SortButtonProps) {
  const color = order ? "ink" : "ink-3";
  return (
    <Pressable
      role="button"
      aria-label={order ? `${title} 정렬, ${ORDER_NAMES[order]}` : `${title} 정렬`}
      onPress={() => onSort(nextSortOrder(order))}
      hitSlop={last ? LAST_SLOP : SLOP}
      style={[styles.sort, align === "center" && styles.center, align === "end" && styles.end]}
    >
      <Text type="label" color={color} lines={1}>{title}</Text>
      {order ? (
        <Turn on={order === "ascending"}>
          <Icon name="chevron-down" size={14} color={colors[color]} />
        </Turn>
      ) : (
        <Icon name="chevrons-up-down" size={14} color={colors[color]} />
      )}
    </Pressable>
  );
}

const SLOP = headSlop({ width: SIZE, height: SIZE });
/** 앞 열의 물음표가 왼쪽을 덮어도 누르는 폭이 남게 끝 열은 오른쪽 여백과 표 밖까지 넓힌다. */
const LAST_SLOP = { ...SLOP, right: space[12] + TOUCH_MIN - SIZE };

const styles = StyleSheet.create({
  head: { flexDirection: "row", height: SIZE, backgroundColor: colors.surface },
  first: { borderTopLeftRadius: radius[16], borderTopRightRadius: radius[16] },
  // 물음표의 닿는 자리가 옆 열 위로 나간다
  above: { zIndex: 1 },
  title: { flexDirection: "row", alignItems: "center", height: SIZE },
  // 오른쪽 맞춤 열의 제목은 숫자와 끝을 맞추고, 틈 2 와 물음표 14 는 다음 열과의 사이에 건다
  hang: { marginRight: -space[16] },
  sort: { flexDirection: "row", alignItems: "center", gap: space[2], minWidth: SIZE, height: SIZE },
  center: { justifyContent: "center" },
  end: { flexDirection: "row-reverse" },
  busy: { position: "absolute", right: 0, bottom: 0, left: 0, height: 2, backgroundColor: colors.ink },
});
