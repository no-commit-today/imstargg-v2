import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { RotationEvent } from "@/domains/event/model";
import { routes } from "@/lib/routes";
import { remainingLabel } from "@/lib/time";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { colors, modeColors, radius, space } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { useNow } from "~/platform/useNow";

const HEIGHT = 44;
/** 한 줄로 늘어놓은 카드에서 맵 이름의 가장 긴 폭. 카드로는 176 이다. */
const NAME_MAX = 128;
/** 맵 이름 20 과 작은 줄 16. */
const WORDS_HEIGHT = 36;

type FaceProps = { pressed?: boolean; modeBg?: string; mode: ReactNode; children: ReactNode };

/** 카드의 면: 왼쪽 끝의 모드 칸과 글의 자리. */
const Face = ({ pressed = false, modeBg, mode, children }: FaceProps) => (
  <View style={[styles.card, pressed && styles.pressed]}>
    <View style={[styles.mode, { backgroundColor: modeBg }]}>{mode}</View>
    <View style={styles.words}>{children}</View>
  </View>
);

type Props = {
  rotation: RotationEvent;
  /** 폭을 칸이 정한다. 아니면 글자만큼이다. */
  fill?: boolean;
  /** 미끄러지는 줄을 잡은 손인가. 멈추려고 누른 것이라 이벤트로 가지 않는다. */
  isCaught?: () => boolean;
};

/** 지금 진행 중인 이벤트 하나. 끝난 것은 남은 시간의 자리에 모드 이름을 보인다. */
export function RotationCard({ rotation: { event, endTime }, fill, isCaught }: Props) {
  const router = useRouter();
  const scale = useFontScale();
  const left = remainingLabel(endTime, useNow());
  const mode = event.mode?.name ?? "이벤트";
  const open = () => {
    if (!isCaught?.()) router.navigate(routes.event(event.id));
  };
  return (
    <Pressable
      role="link"
      aria-label={[event.mapName, mode, left].filter(Boolean).join(", ")}
      hitSlop={touchSlop({ height: HEIGHT })}
      onPress={open}
      // 오래 누른 것은 멈춰 보려는 것이다. 이것이 있어야 0.5초 넘게 누른 손을 떼도 onPress 가 불리지 않는다
      onLongPress={() => undefined}
      style={styles.grow}
    >
      {({ pressed }) => (
        <Face
          pressed={pressed}
          modeBg={modeColors[event.mode?.colorKey ?? "other"].bg}
          mode={<GameImage src={event.mode?.iconImageUrl} style={styles.icon} />}
        >
          <Text type="body-compact-strong" lines={1} style={!fill && { maxWidth: NAME_MAX * scale }}>{event.mapName}</Text>
          <Text type="caption" color="ink-2" lines={1}>{left ?? mode}</Text>
        </Face>
      )}
    </Pressable>
  );
}

/** 받는 동안의 카드. */
export function RotationCardSkeleton() {
  return (
    <View style={styles.waiting}>
      <Face mode={<Skeleton shape="fill" />}>
        <View style={[styles.lines, { height: WORDS_HEIGHT * useFontScale() }]}>
          <Skeleton width="72%" />
          <Skeleton width="44%" height={12} />
        </View>
      </Face>
    </View>
  );
}

const styles = StyleSheet.create({
  // 한 벌이 줄보다 짧으면 늘어나 채운다
  grow: { flexGrow: 1 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[8],
    minHeight: HEIGHT,
    paddingRight: space[8],
    borderRadius: radius[12],
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors["surface-hover"] },
  mode: { alignItems: "center", justifyContent: "center", alignSelf: "stretch", width: 32 },
  icon: { width: 22, height: 22 },
  words: { flexGrow: 1, flexShrink: 1 },
  // 글이 없어 폭을 정해 준다
  waiting: { width: 120 },
  lines: { justifyContent: "center", gap: space[6] },
});
