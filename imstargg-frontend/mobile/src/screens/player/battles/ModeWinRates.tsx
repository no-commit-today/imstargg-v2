import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { ModeBattleSummaries } from "@/domains/battle/summary";
import { formatPercentInt } from "@/lib/format";
import { FoldCard } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { ModeTile } from "~/ds/ModeTile";
import { columnWidth } from "~/ds/table/columns";
import { Text } from "~/ds/Text";
import { sizes, space } from "~/ds/tokens";

const RATE_WIDTH = { base: 56, text: 42, gap: 2 };

/** 최근 25전투의 모드별 승률. 처음에는 접혀 있다. */
export function ModeWinRates({ summary: { modes, rest } }: { summary: ModeBattleSummaries }): ReactNode {
  const width = columnWidth(RATE_WIDTH, useFontScale());
  return (
    <FoldCard title="모드별 승률">
      <View style={styles.rows}>
        {modes.map(({ key, name, colorKey, iconUrl, counted, winRate }) => (
          <View key={key} accessible aria-label={`${name}, ${counted}전투, 승률 ${winRate === null ? "없음" : formatPercentInt(winRate)}`} style={styles.row}>
            <View style={styles.mode}>
              <ModeTile mode={colorKey} iconUrl={iconUrl} name={name} />
            </View>
            <Text type="caption" color="ink-3">{`${counted}전투`}</Text>
            <Text type="metric-xs" align="right" style={{ width }}>{formatPercentInt(winRate)}</Text>
          </View>
        ))}
      </View>
      {rest ? <Text type="caption" color="ink-3" style={styles.rest}>{`그 외 ${rest.modes}개 모드 · ${rest.counted}전투`}</Text> : null}
    </FoldCard>
  );
}

const styles = StyleSheet.create({
  // 넓은 화면에서 이름과 승률이 멀어지지 않게 한다
  rows: { maxWidth: 480 },
  row: { flexDirection: "row", alignItems: "center", gap: space[12], minHeight: sizes["row-h-mobile"] },
  mode: { flex: 1, minWidth: 0, flexDirection: "row" },
  rest: { paddingTop: space[8] },
});
