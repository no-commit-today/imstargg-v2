import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { TopBrawler } from "@/domains/statistics/brawlerRows";
import { formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { colors, radius, space } from "~/ds/tokens";

export const TOP_COUNT = 3;

/** 카드의 면. 읽는 문장은 누르는 면이 가지므로 안의 배지와 글은 따로 읽지 않는다. */
const Card = ({ pressed = false, children }: { pressed?: boolean; children: ReactNode }) => (
  <View aria-hidden collapsable={false} style={[styles.card, pressed && styles.pressed]}>{children}</View>
);

/** 이번 패치 티어 상위. 셋이 안 되면 남는 칸을 비워 둔다. */
export function TopBrawlers({ tops }: { tops: readonly TopBrawler[] }) {
  const router = useRouter();
  return (
    <View style={styles.row}>
      {tops.map(({ brawler, tier, winRate }) => (
        <Pressable
          key={brawler.id}
          role="link"
          aria-label={`${brawler.name}, 티어 ${tier}, 승률 ${formatPercent(winRate)}`}
          onPress={() => router.navigate(routes.brawler(brawler.id))}
          style={styles.cell}
        >
          {({ pressed }) => (
            <Card pressed={pressed}>
              <BrawlerAvatar decorative size="fill" name={brawler.name} imageUrl={brawler.portraitImageUrl} rarity={brawlerRarityKey(brawler.rarity)} />
              <View style={styles.words}>
                <Text type="body-compact-strong" lines={1}>{brawler.name}</Text>
                <View style={styles.stat}>
                  <TierBadge tier={tier} size={20} />
                  <Text type="home-win-rate">{formatPercent(winRate)}</Text>
                </View>
              </View>
            </Card>
          )}
        </Pressable>
      ))}
      {Array.from({ length: TOP_COUNT - tops.length }, (_, i) => <View key={i} style={styles.cell} />)}
    </View>
  );
}

/** 받는 동안의 카드 셋. */
export function TopBrawlersSkeleton() {
  // 글 한 줄의 높이 20 이 덩어리 16 과 위아래 2 다
  const around = { paddingVertical: space[2] * useFontScale() };
  return (
    <View aria-busy style={styles.row}>
      {Array.from({ length: TOP_COUNT }, (_, i) => (
        <View key={i} style={styles.cell}>
          <Card>
            <View style={styles.portrait}><Skeleton shape="fill" /></View>
            <View style={styles.words}>
              <View style={around}><Skeleton width="64%" /></View>
              <View style={[around, styles.statWait]}><Skeleton width="64%" /></View>
            </View>
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space[8] },
  cell: { flex: 1 },
  card: { paddingBottom: space[8], borderRadius: radius[12], overflow: "hidden", backgroundColor: colors.surface },
  pressed: { backgroundColor: colors["surface-hover"] },
  // 브롤러 초상의 비율
  portrait: { aspectRatio: 1000 / 617 },
  words: { paddingTop: space[6], paddingHorizontal: space[8] },
  stat: { flexDirection: "row", alignItems: "center", gap: space[6], marginTop: space[2] },
  statWait: { marginTop: space[2] },
});
