import { Fragment, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { formatNumber } from "@/lib/format";
import { Card } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { colors, radius, space, textStyles } from "~/ds/tokens";
import type { DistributionRow } from "./clubView";

const TITLE = "트로피 분포";
const TRACK = 8;

type Props = {
  rows: readonly DistributionRow[];
  /** 필요 트로피의 점선은 rows[requiredAt] 바로 앞이다. 없으면 null. */
  requiredAt: number | null;
  requiredTrophies: number;
};

/** 트로피 구간마다의 멤버 수. */
export function TrophyDistribution({ rows, requiredAt, requiredTrophies }: Props): ReactNode {
  const line = <RequiredLine trophies={requiredTrophies} />;
  return (
    <Card title={TITLE}>
      <View style={styles.rows}>
        {rows.map(({ label, count, share }, i) => (
          <Fragment key={label}>
            {i === requiredAt ? line : null}
            <View accessible aria-label={`${label}, ${count}명`} style={styles.row}>
              <Text type="caption" color="ink-2" lines={1} style={styles.label}>{label}</Text>
              <View style={styles.track}>
                <View style={[styles.bar, { width: `${share * 100}%` }]} />
              </View>
              <Text type="data-strong" align="right" lines={1} style={styles.count}>{`${count}명`}</Text>
            </View>
          </Fragment>
        ))}
        {requiredAt === rows.length ? line : null}
      </View>
    </Card>
  );
}

const RequiredLine = ({ trophies }: { trophies: number }) => (
  <View style={styles.row}>
    <Dashes />
    <Text type="caption" color="ink-3">{`필요 트로피 ${formatNumber(trophies)}`}</Text>
    <Dashes />
  </View>
);

/** 점선 하나. 한 변에만 테두리를 주면 iOS 가 위아래를 겹쳐 그려, 네 변을 두르고 윗변만 보인다. */
const Dashes = () => <View style={styles.dashes}><View style={styles.dashed} /></View>;

/** 분포가 올 자리. */
export function WaitingDistribution(): ReactNode {
  const height = textStyles["data-strong"].lineHeight * useFontScale();
  return (
    <Card title={TITLE}>
      <View aria-busy style={styles.rows}>
        {Array.from({ length: 5 }, (_, i) => (
          <View key={i} style={[styles.row, { height }]}>
            <View style={styles.label}><Skeleton width={40} height={12} /></View>
            <View style={styles.fill}><Skeleton shape="avatar" width="100%" height={TRACK} corner="pill" /></View>
            <View style={[styles.count, styles.end]}><Skeleton width={24} height={12} /></View>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // 넓은 화면에서 이름과 수가 멀어지지 않게 한다
  rows: { gap: space[8], maxWidth: 480 },
  row: { flexDirection: "row", alignItems: "center", gap: space[8] },
  label: { width: 64 },
  fill: { flex: 1 },
  track: { flex: 1, height: TRACK, borderRadius: radius.pill, backgroundColor: colors.fill, overflow: "hidden" },
  bar: { height: "100%", borderRadius: radius.pill, backgroundColor: colors["ink-2"] },
  count: { width: 40 },
  end: { alignItems: "flex-end" },
  dashes: { flex: 1, height: 1, overflow: "hidden" },
  dashed: { height: 2, borderWidth: 1, borderStyle: "dashed", borderColor: colors["line-control"] },
});
