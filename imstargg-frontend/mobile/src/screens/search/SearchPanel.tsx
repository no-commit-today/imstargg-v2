import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button, IconButton } from "~/ds/Button";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX } from "~/ds/Gutter";
import { HighlightText } from "~/ds/HighlightText";
import { Icon } from "~/ds/Icon";
import { ModeTile } from "~/ds/ModeTile";
import { Skeleton } from "~/ds/Skeleton";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { colors, sizes, space } from "~/ds/tokens";
import { LoadTile } from "./LoadTile";
import type { PanelGroup, PanelRow } from "./panelGroups";

/** 이름 20 과 작은 글 16. */
const WORDS_HEIGHT = 36;

type RowActions = {
  onPick: (row: PanelRow) => void;
  /** 있으면 줄마다 지우기 버튼이 선다. */
  onDelete?: (row: PanelRow) => void;
};

type Props = RowActions & {
  groups: readonly PanelGroup[];
  /** 있으면 머리에 모두 지우기 버튼이 선다. 줄이 없는 묶음에는 없다. */
  onClear?: () => void;
  /** 답을 기다린다. 묶음마다 줄이 올 자리를 하나씩 잡는다. */
  waiting?: boolean;
};

/** 검색 칸 아래의 목록. 줄은 내용의 폭 안에 선다. */
export function SearchPanel({ groups, onPick, onDelete, onClear, waiting }: Props): ReactNode {
  return (
    <PanelFace busy={waiting}>
      {groups.map(({ key, title, count, empty, rows }, i) => (
        <View key={key} style={[styles.group, i > 0 && styles.next]}>
          <View style={styles.head}>
            <Text type="label" color="ink-2" role="heading" aria-label={count ? `${title} ${count}` : undefined}>{title}</Text>
            {count ? <Text type="caption" color="ink-3" aria-hidden style={styles.count}>{count}</Text> : null}
            {onClear && rows.length > 0 ? <Button variant="text" onPress={onClear}>모두 지우기</Button> : null}
          </View>
          {waiting ? <WaitingRow /> : null}
          {rows.map((row) => <Row key={row.key} row={row} onPick={onPick} onDelete={onDelete} />)}
          {empty && rows.length === 0 ? <Text type="caption" color="ink-3" style={styles.empty}>{empty}</Text> : null}
        </View>
      ))}
    </PanelFace>
  );
}

/** 목록이 놓이는 흰 면. 화면 끝까지 닿는다. */
export const PanelFace = ({ busy, children }: { busy?: boolean; children: ReactNode }): ReactNode => (
  <Surface name="card">
    <View testID="search-panel" aria-busy={busy} style={styles.panel}>{children}</View>
  </Surface>
);

function Row({ row, onPick, onDelete }: RowActions & { row: PanelRow }) {
  const { name, sub, highlight, label } = row;
  return (
    <View style={styles.item}>
      <Pressable role="link" aria-label={label} onPress={() => onPick(row)} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        {/* 읽는 문장은 누르는 면이 가지므로 안의 배지는 따로 읽지 않는다 */}
        <View aria-hidden collapsable={false} style={styles.row}>
          <Face row={row} />
          <View style={styles.words}>
            <HighlightText type="body-compact" text={name} query={highlight?.name ?? ""} />
            {sub ? <HighlightText type="caption" text={sub} query={highlight?.sub ?? ""} /> : null}
          </View>
          <End end={row.end} />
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

/** 줄의 얼굴. 모드 칸은 늘 회색이다. */
function Face({ row: { type, name, imageUrl, rarity = null, end } }: { row: PanelRow }) {
  if (type === "event") return <ModeTile mode={null} iconUrl={imageUrl} />;
  if (type === "brawler") return <BrawlerAvatar decorative name={name} imageUrl={imageUrl} rarity={rarity} />;
  if (end?.type === "load") return <LoadTile type={type} />;
  return <BrawlerAvatar decorative type={type} name={name} imageUrl={imageUrl} />;
}

function End({ end }: { end: PanelRow["end"] }) {
  switch (end?.type) {
    case "trophies":
      return (
        <View style={styles.end}>
          <Icon name="trophy" size={16} color={colors["ink-3"]} />
          <Text type="caption" color="ink-2">{end.text}</Text>
        </View>
      );
    case "tier":
      return (
        <View style={styles.end}>
          <TierBadge tier={end.tier} size={20} />
          <Text type="caption" color="ink-2">{end.winRate}</Text>
        </View>
      );
    case "load":
      return (
        <View style={[styles.end, styles.load]}>
          <Text type="label">불러오기</Text>
          <Icon name="chevron-right" size={16} color={colors["ink-3"]} />
        </View>
      );
    default:
      return null;
  }
}

/** 답이 올 줄의 자리. */
const WaitingRow = () => (
  <View style={styles.row}>
    <Skeleton shape="avatar" />
    <View style={[styles.waiting, { height: WORDS_HEIGHT * useFontScale() }]}><Skeleton /></View>
  </View>
);

const styles = StyleSheet.create({
  panel: { paddingVertical: space[6], backgroundColor: colors.surface },
  group: { alignSelf: "center", width: "100%", maxWidth: CONTENT_MAX },
  next: { marginTop: space[6], paddingTop: space[6], borderTopWidth: 1, borderColor: colors.line },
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
  count: { flex: 1, marginLeft: space[4] },
  item: { flexDirection: "row", alignItems: "center" },
  link: { flex: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[12],
    minHeight: 56,
    paddingVertical: space[6],
    paddingHorizontal: sizes["gutter-mobile"],
  },
  pressed: { backgroundColor: colors["surface-hover"] },
  words: { flex: 1, minWidth: 0 },
  end: { flexDirection: "row", alignItems: "center", gap: space[8] },
  load: { gap: space[2] },
  waiting: { justifyContent: "center", width: "45%" },
  delete: { marginRight: space[4] },
  empty: { paddingTop: space[8], paddingBottom: space[12], paddingHorizontal: sizes["gutter-mobile"] },
});
