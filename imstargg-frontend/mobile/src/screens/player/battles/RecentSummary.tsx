import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { resultCountText, type RecentBattleSummary } from "@/domains/battle/summary";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import { formatPercentInt, percentInt } from "@/lib/format";
import { Card } from "~/ds/Card";
import { Delta } from "~/ds/Delta";
import { GameImage } from "~/ds/GameImage";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";

/** 최근 25전투의 승패 · 트로피 변동 · 역할. */
export function RecentSummary({ summary }: { summary: RecentBattleSummary }): ReactNode {
  const { counted, winRate, trophyChange, roles } = summary;
  const record = resultCountText(summary);
  return (
    <Card>
      <View style={styles.root}>
        <Text type="caption" color="ink-2">
          {`최근 ${counted}전투 · `}
          <Text type="label">{record}</Text>
          {trophyChange === null ? null : (
            <>
              {" · 트로피 "}
              <Delta type="label" value={trophyChange} />
            </>
          )}
        </Text>
        <View style={styles.body}>
          <Donut winRate={winRate} label={winRate === null ? `최근 ${counted}전투, ${record}` : `최근 ${counted}전투 승률 ${formatPercentInt(winRate)}, ${record}`} />
          <View style={styles.group}>
            <Text type="label" color="ink-3">역할</Text>
            <RoleBars roles={roles} />
          </View>
        </View>
      </View>
    </Card>
  );
}

const DONUT_SIZE = 64;
/** 둘레가 100 이라 호의 길이가 그대로 퍼센트인 원. */
const RING = { cx: 18, cy: 18, r: 15.915, fill: "none", strokeWidth: 4 };

/** 승률만큼 채운 고리. 승패가 없으면 빈 고리다. */
function Donut({ winRate, label }: { winRate: number | null; label: string }) {
  const percent = percentInt(winRate);
  return (
    <View accessible role="img" aria-label={label} style={styles.donut}>
      <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox="0 0 36 36" style={StyleSheet.absoluteFill}>
        {percent === null ? (
          <Circle {...RING} stroke={colors.fill} />
        ) : (
          <>
            <Circle {...RING} stroke={colors["defeat-arc"]} />
            <Circle {...RING} stroke={colors["win-bg"]} strokeDasharray={[percent, 100 - percent]} transform="rotate(-90 18 18)" />
          </>
        )}
      </Svg>
      {/* '100%' 를 1.3배로 키우면 고리 안쪽보다 넓다 */}
      <Text type="mark" fixed>{formatPercentInt(winRate)}</Text>
    </View>
  );
}

/** 역할마다의 전투 수. 가장 많은 역할의 막대가 가득 찬다. */
function RoleBars({ roles }: Pick<RecentBattleSummary, "roles">) {
  // 모르는 브롤러만 쓰면 모두 0 이다
  const most = Math.max(1, ...roles.map(({ counted }) => counted));
  return (
    <View accessible role="img" aria-label={`역할별 전투 수, ${roles.map(({ role, counted }) => `${roleLabel(role)} ${counted}`).join(", ")}`} style={styles.bars}>
      {roles.map(({ role, counted }) => (
        <View key={role} style={styles.bar}>
          <View style={styles.track}>
            <View style={[styles.filled, { height: `${Math.round((counted / most) * 100)}%` }]} />
          </View>
          <GameImage src={roleIconUrl(role)} style={styles.icon} />
          <Text type="label" color="ink-2" style={styles.count}>{String(counted)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[12] },
  body: { flexDirection: "row", alignItems: "center", gap: space[24] },
  donut: { alignItems: "center", justifyContent: "center", width: DONUT_SIZE, height: DONUT_SIZE },
  group: { flex: 1, minWidth: 0, gap: space[8] },
  bars: { flexDirection: "row", gap: space[4] },
  bar: { flex: 1, alignItems: "center" },
  track: { justifyContent: "flex-end", width: 12, height: 24, overflow: "hidden", borderRadius: radius.pill, backgroundColor: colors.fill },
  filled: { borderRadius: radius.pill, backgroundColor: colors["ink-3"] },
  icon: { width: 16, height: 16, marginTop: space[6] },
  count: { marginTop: space[2] },
});
