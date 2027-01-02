import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { GameText } from "~/ds/GameText";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { colors, modeColors, radius, space } from "~/ds/tokens";
import { EventMap } from "~/features/event-map/EventMap";
import { BESIDE_NAME } from "./eventGrid";

/** 띠의 모드 이름 16 과 맵 이름 16. */
const NAMES_HEIGHT = 32;
/** 이름은 글자를 따라 커지고 띠의 위아래 여백 4 는 그대로다. */
const bandHeight = (scale: number) => NAMES_HEIGHT * scale + 2 * space[4];

type Props = {
  event: BattleEvent;
  /** 남은 시간의 글. 경쟁전 맵이거나 끝났으면 null 이다. */
  left: string | null;
  width: number;
  onPress: (id: number) => void;
};

/** 이벤트 하나: 모드 색의 띠에 모드와 맵의 이름, 그 아래에 맵. */
export const EventCard = memo(function EventCard({ event, left, width, onPress }: Props): ReactNode {
  const scale = useFontScale();
  const tone = modeColors[event.mode?.colorKey ?? "other"];
  const mode = event.mode?.name ?? "이벤트";
  return (
    <Pressable
      role="link"
      aria-label={[event.mapName, mode, left].filter(Boolean).join(", ")}
      onPress={() => onPress(event.id)}
      style={({ pressed }) => [styles.card, { width, backgroundColor: pressed ? tone.pressed : tone.card }]}
    >
      <View style={[styles.band, { height: bandHeight(scale), backgroundColor: tone.bg }]}>
        <GameImage src={event.mode?.iconImageUrl} style={styles.icon} />
        <View style={styles.names}>
          <GameText size="band" width={width - BESIDE_NAME}>{mode}</GameText>
          <Text type="caption" ink={tone.ink} lines={1}>{event.mapName}</Text>
        </View>
      </View>
      <View testID="card-map" style={styles.map}><EventMap event={event} left={left} /></View>
    </Pressable>
  );
});

/** 받는 동안의 카드. */
export function EventCardSkeleton({ width }: { width: number }): ReactNode {
  const scale = useFontScale();
  return (
    <View style={[styles.card, styles.waiting, { width }]}>
      <View style={[styles.lines, { height: bandHeight(scale), gap: space[4] * scale }]}>
        <Skeleton width="72%" height={14} />
        <Skeleton width="48%" height={12} />
      </View>
      <View style={[styles.map, styles.waitingMap]}><Skeleton shape="fill" corner={4} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius[16], overflow: "hidden" },
  band: { flexDirection: "row", alignItems: "center", gap: space[4], paddingLeft: space[6], paddingRight: space[8] },
  icon: { width: 16, height: 16 },
  names: { flex: 1, minWidth: 0 },
  map: { aspectRatio: 4 / 5 },
  waiting: { backgroundColor: colors.surface },
  lines: { justifyContent: "center", paddingHorizontal: space[8] },
  waitingMap: { padding: space[4] },
});
