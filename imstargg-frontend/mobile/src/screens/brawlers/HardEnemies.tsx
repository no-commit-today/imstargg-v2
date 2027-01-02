import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import { hardMatchups } from "@/domains/statistics/matchupRows";
import { statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button } from "~/ds/Button";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { sizes, space } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { useRetry } from "~/platform/useRetry";

const COUNT = 3;
const SIZE = sizes["control-h"];

type Props = {
  brawlerId: number;
  filter: StatsFilter;
  onPress: (id: number) => void;
};

/** 이 브롤러의 승률이 가장 낮은 상대 셋. 줄을 펼칠 때 받는다. */
export function HardEnemies({ brawlerId, filter, onPress }: Props): ReactNode {
  const { data, offline, failed, retrying, retry } = useRetry(useQuery(statsQueries.enemyResult(brawlerId, filter)));
  if (offline || failed) {
    return (
      <View style={styles.line}>
        <Message>{offline ? "인터넷에 연결되지 않았어요" : "통계를 불러오지 못했어요"}</Message>
        <Button variant="text" busy={retrying} onPress={retry}>다시 시도</Button>
      </View>
    );
  }
  if (!data) return <View aria-busy style={styles.line}><Skeleton width={144} /></View>;
  const enemies = hardMatchups(data).slice(0, COUNT).map(({ members }) => members[0]!);
  if (enemies.length === 0) return <View style={styles.line}><Message>데이터가 부족해요</Message></View>;
  return <EnemyPins enemies={enemies} onPress={onPress} />;
}

const Message = ({ children }: { children: string }) => <Text type="body-compact-strong" color="ink-3" style={styles.message}>{children}</Text>;

/** 상대의 핀과 이름. 누르면 그 브롤러로 간다. */
export function EnemyPins({ enemies, onPress }: { enemies: readonly Brawler[]; onPress: Props["onPress"] }): ReactNode {
  return (
    <View style={[styles.line, styles.pins]}>
      {enemies.map(({ id, name, pinImageUrl }) => (
        <Pressable key={id} role="link" aria-label={name} onPress={() => onPress(id)} hitSlop={touchSlop({ width: SIZE, height: SIZE })} style={styles.pin}>
          {({ pressed }) => (
            <>
              <BrawlerAvatar decorative type="pin" size={24} name={name} imageUrl={pinImageUrl} />
              <Text type="caption" color={pressed ? "ink" : "ink-2"}>{name}</Text>
            </>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // 무엇이 서도 핀 줄의 높이라, 값이 올 때 아래의 줄이 밀리지 않는다
  line: { flexDirection: "row", alignItems: "center", gap: space[8], minHeight: SIZE },
  message: { flexShrink: 1 },
  // 두 줄로 꺾여도 아랫줄의 넓힌 자리가 윗줄을 덮지 않는다
  pins: { flexWrap: "wrap", rowGap: space[4], columnGap: space[16] },
  pin: { flexDirection: "row", alignItems: "center", gap: space[4], minWidth: SIZE, height: SIZE },
});
