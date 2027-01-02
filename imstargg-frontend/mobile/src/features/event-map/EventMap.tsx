import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";

const CHIP_HEIGHT = 24;
const NO_INSET = { top: 0, right: 0, bottom: 0, left: 0 };

type Props = {
  event: BattleEvent;
  /** 남은 시간의 글. 없으면 칩을 두지 않는다. */
  left: string | null;
  /** 맵 이름이 옆의 글에 없는 자리에서 읽을 이름. */
  alt?: string;
  /** 칸의 끝에서 그림까지. 칩의 자리는 그대로다. */
  inset?: { top: number; right: number; bottom: number; left: number };
};

/** 이벤트의 맵과 그 왼쪽 위의 남은 시간. 부모의 칸을 채운다. 등록된 그림이 없으면 모드의 아이콘이다. */
export function EventMap({ event, left, alt, inset = NO_INSET }: Props): ReactNode {
  const height = CHIP_HEIGHT * useFontScale();
  return (
    <>
      {event.mapImageUrl ? (
        <GameImage src={event.mapImageUrl} alt={alt} style={[styles.picture, inset]} />
      ) : (
        <View style={[styles.picture, styles.instead, inset]}>
          <GameImage src={event.mode?.iconImageUrl} style={styles.icon} />
        </View>
      )}
      {left ? (
        <View style={[styles.chip, { height }]}>
          <Text type="label" color="header-ink" lines={1}>{left}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  picture: { position: "absolute" },
  instead: { alignItems: "center", justifyContent: "center" },
  icon: { width: 40, height: 40 },
  chip: {
    position: "absolute",
    top: space[8],
    left: space[8],
    justifyContent: "center",
    paddingHorizontal: space[8],
    borderRadius: radius.pill,
    backgroundColor: colors["map-chip"],
  },
});
