import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button, IconButton } from "~/ds/Button";
import { CONTENT_MAX } from "~/ds/Gutter";
import { ModeTile } from "~/ds/ModeTile";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, sizes, space } from "~/ds/tokens";
import type { PanelGroup, PanelRow } from "./panelGroups";

type RowActions = {
  onPick: (row: PanelRow) => void;
  /** 있으면 줄마다 지우기 버튼이 선다. */
  onDelete?: (row: PanelRow) => void;
};

type Props = RowActions & {
  groups: readonly PanelGroup[];
  /** 있으면 머리에 모두 지우기 버튼이 선다. 줄이 없는 묶음에는 없다. */
  onClear?: () => void;
};

/** 검색 칸 아래의 목록. 면은 화면 끝까지 닿고 줄은 내용의 폭 안에 선다. */
export function SearchPanel({ groups, onPick, onDelete, onClear }: Props): ReactNode {
  return (
    <Surface name="card">
      <View testID="search-panel" style={styles.panel}>
        {groups.map(({ key, title, empty, rows }) => (
          <View key={key} style={styles.group}>
            <View style={styles.head}>
              <Text type="label" color="ink-2" role="heading">{title}</Text>
              {onClear && rows.length > 0 ? <Button variant="text" onPress={onClear}>모두 지우기</Button> : null}
            </View>
            {rows.map((row) => <Row key={row.key} row={row} onPick={onPick} onDelete={onDelete} />)}
            {rows.length === 0 ? <Text type="caption" color="ink-3" style={styles.empty}>{empty}</Text> : null}
          </View>
        ))}
      </View>
    </Surface>
  );
}

function Row({ row, onPick, onDelete }: RowActions & { row: PanelRow }) {
  const { name, sub, label } = row;
  return (
    <View style={styles.item}>
      <Pressable role="link" aria-label={label} onPress={() => onPick(row)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <Face row={row} />
        <View style={styles.words}>
          <Text type="body-compact" lines={1}>{name}</Text>
          {sub ? <Text type="caption" color="ink-3" lines={1}>{sub}</Text> : null}
        </View>
      </Pressable>
      {onDelete ? (
        <View style={styles.delete}>
          <IconButton icon="x" label={`${name} 지우기`} onPress={() => onDelete(row)} />
        </View>
      ) : null}
    </View>
  );
}

/** 줄의 얼굴. 저장한 값에 희귀도와 모드 색이 없어 회색이다. */
function Face({ row: { type, name, imageUrl } }: { row: PanelRow }) {
  if (type === "event") return <ModeTile mode={null} iconUrl={imageUrl} />;
  if (type === "brawler") return <BrawlerAvatar decorative name={name} imageUrl={imageUrl} rarity={null} />;
  return <BrawlerAvatar decorative type={type} name={name} imageUrl={imageUrl} />;
}

const styles = StyleSheet.create({
  panel: { paddingVertical: space[6], backgroundColor: colors.surface },
  group: { alignSelf: "center", width: "100%", maxWidth: CONTENT_MAX },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 32,
    paddingLeft: sizes["gutter-mobile"],
    paddingRight: space[4],
    // 버튼이 아래로 넓힌 누르는 자리를 첫 줄이 덮지 않게 한다
    zIndex: 1,
  },
  item: { flexDirection: "row", alignItems: "center" },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[12],
    minHeight: 56,
    paddingVertical: space[6],
    paddingHorizontal: sizes["gutter-mobile"],
  },
  pressed: { backgroundColor: colors["surface-hover"] },
  words: { flex: 1, minWidth: 0 },
  delete: { marginRight: space[4] },
  empty: { paddingTop: space[8], paddingBottom: space[12], paddingHorizontal: sizes["gutter-mobile"] },
});
