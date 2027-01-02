import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Card } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { colors, radius, sizes, space, textStyles } from "~/ds/tokens";

/** 요약의 역할 묶음에서 글자를 따라 크지 않는 높이(막대 · 아이콘 · 사이)와 글자 두 줄. */
const ROLES = { fixed: 56, text: 2 * textStyles.label.lineHeight };
/** 전투 줄에서 글자를 따라 크지 않는 높이(위아래 여백 · 사이 · 초상)와 첫 줄의 글자. */
const BATTLE = { fixed: 40, text: textStyles["body-compact-strong"].lineHeight, min: 64 };

/** 처음 받는 동안의 요약과 전투 다섯 줄. */
export function LoadingBattles(): ReactNode {
  const scale = useFontScale();
  const battle = { height: Math.max(BATTLE.min, BATTLE.fixed + BATTLE.text * scale) };
  return (
    <>
      <Card>
        <View aria-busy style={styles.summary}>
          <View style={{ paddingVertical: space[2] * scale }}><Skeleton width={196} height={12} /></View>
          <View style={styles.body}>
            <Skeleton shape="avatar" width={64} height={64} corner="pill" />
            <View style={styles.grow}><Skeleton shape="avatar" width="100%" height={ROLES.fixed + ROLES.text * scale} corner={4} /></View>
          </View>
        </View>
      </Card>
      <Card title="최근 전투" flush>
        <View testID="loading-battles" aria-busy style={styles.battles}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.battle, battle]}>
              <View style={styles.line}>
                <Skeleton width={32} />
                <Skeleton width={112} />
                <View style={styles.time}><Skeleton width={44} height={12} /></View>
              </View>
              <View style={styles.line}>
                <Skeleton shape="avatar" width={39} height={sizes["avatar-24"]} />
                <Skeleton width={136} />
              </View>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space[12] },
  body: { flexDirection: "row", alignItems: "center", gap: space[24] },
  grow: { flex: 1 },
  battles: { gap: space[4], paddingHorizontal: space[8], paddingBottom: space[4] },
  battle: {
    justifyContent: "center",
    gap: space[4],
    paddingLeft: space[12],
    // 꺾쇠의 자리를 비운다
    paddingRight: space[12] + sizes["control-h"] + space[8],
    borderRadius: radius[12],
    backgroundColor: colors.fill,
  },
  line: { flexDirection: "row", alignItems: "center", gap: space[6] },
  time: { marginLeft: "auto" },
});
