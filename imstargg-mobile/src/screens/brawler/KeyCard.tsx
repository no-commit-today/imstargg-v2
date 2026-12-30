import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { formatNumber, formatPercent } from "@/lib/format";
import { Button } from "~/ds/Button";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX } from "~/ds/Gutter";
import { Icon, type IconName } from "~/ds/Icon";
import { MetricDescription } from "~/ds/MetricDescription";
import { Skeleton } from "~/ds/Skeleton";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { colors, radius, sizes, space, textStyles } from "~/ds/tokens";
import { StatsMetaLine, WaitingStatsMetaLine } from "~/features/stats-meta/StatsMetaLine";

export type KeyState =
  | { type: "ok"; row: BrawlerStatsRow }
  /** `now` 는 보이던 값을 다른 조건으로 다시 받는 중이다. */
  | { type: "loading"; now: boolean }
  | { type: "insufficient" | "preparing" }
  | { type: "error" | "offline"; retrying: boolean; onRetry: () => void };

type Props = {
  state: KeyState;
  /** 고른 구간이 경쟁전이다. 받는 동안에도 밴률의 자리를 둬 값이 와도 아래가 밀리지 않는다. */
  ranked: boolean;
  lastBattleAt: string | null;
};

type ProblemState = Exclude<KeyState, { type: "ok" | "loading" }>;

const PROBLEMS: Record<ProblemState["type"], { icon: IconName; text: string }> = {
  insufficient: { icon: "circle-dashed", text: "데이터가 부족해요" },
  preparing: { icon: "hourglass", text: "통계를 준비하고 있어요" },
  error: { icon: "circle-alert", text: "통계를 불러오지 못했어요" },
  offline: { icon: "circle-alert", text: "인터넷에 연결되지 않았어요" },
};

/** 1배에서 잰 '46.2%' 의 폭 70.15 와, 안드로이드가 글자 크기를 px 로 올림해 늘어나는 폭. */
const PERCENT = 72;

/** 전투 수 한 줄과 칸 한 줄에 드는 글 세 줄의 높이. */
const LINES = textStyles.caption.lineHeight + textStyles.label.lineHeight + textStyles["metric-md"].lineHeight;

/** 머리 아래의 지표 카드: 전투 수와 최근 업데이트 한 줄, 티어 · 승률 · 픽률. 경쟁전 구간이면 밴률까지 두 줄이다. */
export function KeyCard({ state, ranked, lastBattleAt }: Props): ReactNode {
  return (
    <Surface name="card">
      {state.type === "ok" || state.type === "loading" ? <Metrics state={state} ranked={ranked} lastBattleAt={lastBattleAt} /> : <Problem state={state} />}
    </Surface>
  );
}

function Metrics({ state, ranked, lastBattleAt }: Omit<Props, "state"> & { state: Exclude<KeyState, ProblemState> }) {
  const scale = useFontScale();
  const row = state.type === "ok" ? state.row : null;
  const now = state.type === "loading" && state.now;
  const waiting = <View style={{ paddingVertical: space[6] * scale }}><Skeleton width={70} now={now} /></View>;
  // 칸 셋이 한 줄에 선 폭이다. 좁은 화면에서 글자를 키우면 % 가 다음 줄로 꺾인다
  const room = (Math.min(useWindowDimensions().width, CONTENT_MAX) - 2 * sizes["gutter-mobile"] - 2 * space[12] - 2 * space[8]) / 3;
  const percent = (rate: number) => <Text type="metric-md" maxScale={room / PERCENT}>{formatPercent(rate)}</Text>;
  const cells = [
    <KeyCell key="tier" label="티어">
      {row ? (
        <View style={styles.tier}>
          <TierBadge tier={row.tier} />
          <Text type="caption" color="ink-2">{`${formatNumber(row.tierScore)}점`}</Text>
        </View>
      ) : waiting}
    </KeyCell>,
    <KeyCell key="winRate" label="승률">{row ? percent(row.winRate) : waiting}</KeyCell>,
    <KeyCell key="pickRate" label="픽률" description={METRIC_DESCRIPTION.pickRate}>{row ? percent(row.pickRate) : waiting}</KeyCell>,
  ];
  const banRate = row ? row.banRate : null;
  if (row ? banRate !== null : ranked) {
    cells.push(<KeyCell key="banRate" label="밴률" description={METRIC_DESCRIPTION.banRate}>{banRate === null ? waiting : percent(banRate)}</KeyCell>);
  }
  const lines = cells.length > 3 ? [cells.slice(0, 2), cells.slice(2)] : [cells];
  return (
    <View testID="key-card" aria-busy={!row} style={[styles.card, styles.metrics]}>
      {row ? <StatsMetaLine battles={row.battleCount} lastBattleAt={lastBattleAt} /> : <WaitingStatsMetaLine width={180} now={now} />}
      {lines.map((line, i) => <View key={i} style={styles.line}>{line}</View>)}
    </View>
  );
}

function KeyCell({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <View collapsable={false} style={styles.cell}>
      <View style={styles.label}>
        <Text type="label" color="ink-2">{label}</Text>
        {description ? <MetricDescription metric={label} text={description} /> : null}
      </View>
      {children}
    </View>
  );
}

/** 값이 없는 까닭 한 줄. 칸이 한 줄인 카드와 높이가 같아 아래가 밀리지 않는다. */
function Problem({ state }: { state: ProblemState }) {
  const { icon, text } = PROBLEMS[state.type];
  const minHeight = 2 * space[12] + space[8] + space[2] + LINES * useFontScale();
  return (
    <View testID="key-card" style={[styles.card, styles.problem, { minHeight }]}>
      <Icon name={icon} color={colors["ink-3"]} />
      <View aria-live="polite" collapsable={false} style={styles.message}>
        <Text type="caption" color="ink-3">{text}</Text>
      </View>
      {"onRetry" in state ? <Button variant="secondary" busy={state.retrying} onPress={state.onRetry}>다시 시도</Button> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[12], borderRadius: radius[16], backgroundColor: colors.surface },
  metrics: { gap: space[8] },
  line: { flexDirection: "row", gap: space[8] },
  cell: { flex: 1, gap: space[2] },
  label: { flexDirection: "row", alignItems: "center" },
  tier: { flexDirection: "row", alignItems: "center", gap: space[6] },
  problem: { flexDirection: "row", alignItems: "center", gap: space[8] },
  message: { flexShrink: 1 },
});
