import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { formatPercentPoint } from "@/domains/statistics/compare";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import { formatNumber } from "@/lib/format";
import { formatRelativeTime, remainingLabel } from "@/lib/time";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Chip } from "~/ds/Chip";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { CONTENT_MAX } from "~/ds/Gutter";
import { Skeleton } from "~/ds/Skeleton";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, modeColors, radius, sizes, space, textStyles } from "~/ds/tokens";
import { EventMap } from "~/features/event-map/EventMap";
import { WaitingStatsMetaLine } from "~/features/stats-meta/StatsMetaLine";
import { useNow } from "~/platform/useNow";
import type { ShownEvent } from "./useEvent";

/** 색 면의 폭과, 비스듬한 끝이 위에서 아래로 가며 들어오는 폭. */
const TONE = 124;
const CUT = 16;
/** 색 면의 끝에서 맵까지. 오른쪽은 비스듬한 끝을 피한다. */
const MAP_INSET = { top: space[12], right: space[20], bottom: space[12], left: space[8] };
const MODE_ICON = 20;
/** 1배에서 잰 '+12.4%p' 의 폭. */
const DIFF = 53;

/** 머리에 드는 통계. */
export type HeroStats = {
  /** 순위형의 응답에는 없어 null 이다. */
  battles: number | null;
  /** 보이는 패치가 목록에서 사라졌으면 null. */
  lastBattleAt: string | null;
  /** 평소보다 승률이 높은 브롤러 셋까지. 순위형은 비어 있다. */
  best: readonly ResultStatsRow[];
};

type Props = {
  /** 아직 모르면 undefined. */
  shown: ShownEvent | undefined;
  /** 통계를 모으는 모드다. 상태 칩은 통계가 지금 쌓이는지를 보이므로 아니면 두지 않는다. */
  tracked: boolean;
  /** 받는 중이면 waiting, 보일 통계가 없으면 null. */
  stats: HeroStats | "waiting" | null;
  /** 셋을 보이는 결과형이다. 받는 동안에도 셋의 자리를 둬 값이 와도 아래가 밀리지 않는다. */
  withBest: boolean;
  onPressBrawler: (id: number) => void;
};

/** 이벤트 상세의 머리: 모드 색 위의 맵, 이름과 통계의 전투 수, 평소보다 승률이 높은 브롤러 셋. */
export function MapHero({ shown, tracked, stats, withBest, onPressBrawler }: Props): ReactNode {
  // 남은 시간과 '현재 진행 중' 이 함께 사라지게 시각을 한 번만 읽는다
  const now = useNow();
  const left = shown?.endTime ? remainingLabel(shown.endTime, now) : null;
  const waiting = stats === "waiting";
  const best = waiting || !stats ? [] : stats.best;
  const hasBest = withBest && (waiting || best.length > 0);
  const live = tracked && left !== null;
  const rankedMap = tracked && !!shown?.ranked;
  return (
    <Surface name="card">
      <View testID="map-hero" aria-busy={!shown} style={styles.card}>
        <View testID="hero-map" style={styles.map}>
          <Svg aria-hidden width="100%" height="100%" viewBox={`0 0 ${TONE} 100`} preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d={`M0 0H${TONE}L${TONE - CUT} 100H0Z`} fill={shown ? modeColors[shown.event.mode?.colorKey ?? "other"].bg : colors.line} />
          </Svg>
          {shown ? <EventMap event={shown.event} left={left} alt={`${shown.event.mapName} 맵`} inset={MAP_INSET} /> : null}
        </View>
        <View style={styles.side}>
          <View style={[styles.words, !hasBest && styles.alone]}>
            {shown ? <Name event={shown.event} /> : <WaitingName />}
            {waiting ? <WaitingStatsMetaLine width={shown && !withBest ? 48 : 136} /> : null}
            {stats && !waiting ? <MetaLine battles={stats.battles} lastBattleAt={stats.lastBattleAt} now={now} /> : null}
            {live || rankedMap ? (
              <View style={styles.chips}>
                {live ? <Chip image="/assets/icon_trophy.webp">현재 진행 중</Chip> : null}
                {rankedMap ? <Chip image="/assets/icon_ranked_front.png">경쟁전 맵</Chip> : null}
              </View>
            ) : null}
          </View>
          {hasBest ? <Best rows={waiting ? null : best} onPress={onPressBrawler} /> : null}
        </View>
      </View>
    </Surface>
  );
}

const Name = ({ event: { mode, mapName } }: Pick<ShownEvent, "event">) => (
  <>
    <View style={styles.mode}>
      <GameImage src={mode?.iconImageUrl} style={styles.modeIcon} />
      <Text type="data-strong" color="ink-2" style={styles.modeName}>{mode?.name ?? "이벤트"}</Text>
    </View>
    <Text type="title-2" role="heading">{mapName}</Text>
  </>
);

/** 모드와 맵 이름이 올 자리. */
function WaitingName() {
  const scale = useFontScale();
  return (
    <>
      <View style={[styles.line, { height: Math.max(MODE_ICON, textStyles["data-strong"].lineHeight * scale) }]}><Skeleton width={72} height={12} /></View>
      <View style={[styles.line, { height: textStyles["title-2"].lineHeight * scale }]}><Skeleton width={96} height={20} /></View>
    </>
  );
}

/** 전투 수와 마지막 전투의 시각. 기기는 한국어를 낱말 가운데서 꺾으므로 조각을 나눠 가운뎃점 뒤에서만 꺾는다. */
function MetaLine({ battles, lastBattleAt, now }: Omit<HeroStats, "best"> & { now: number }) {
  const count = battles === null ? null : `${formatNumber(battles)}전투`;
  const since = lastBattleAt === null ? null : formatRelativeTime(lastBattleAt, now);
  if (!count && !since) return null;
  return (
    <View accessible aria-label={[count, since && `최근 업데이트: ${since}`].filter(Boolean).join(", ")} style={styles.meta}>
      {/* 글의 끝에 선 보통 빈칸은 사라진다 */}
      {count ? <Text type="caption" color="ink-2">{since ? `${count}\u00a0·\u00a0` : count}</Text> : null}
      {since ? <Text type="caption" color="ink-2">{since}</Text> : null}
    </View>
  );
}

/** 평소보다 승률이 높은 브롤러. 받는 중이면 rows 가 null 이고 셋의 자리만 둔다. */
function Best({ rows, onPress }: { rows: readonly ResultStatsRow[] | null; onPress: (id: number) => void }) {
  const beside = 2 * sizes["gutter-mobile"] + TONE + space[8] + space[12];
  const width = (Math.min(useWindowDimensions().width, CONTENT_MAX) - beside - 2 * space[8]) / 3;
  const maxScale = width / DIFF;
  return (
    <View style={styles.best}>
      <Text type="label" color="ink-3" role="heading">평소보다 승률이 높은 브롤러</Text>
      <View aria-busy={!rows} style={styles.picks}>
        {rows
          ? rows.map((row) => <BestPick key={row.brawler.id} row={row} width={width} maxScale={maxScale} onPress={onPress} />)
          : [0, 1, 2].map((i) => <WaitingBestPick key={i} width={width} maxScale={maxScale} />)}
      </View>
    </View>
  );
}

type BestPickProps = {
  row: ResultStatsRow;
  width: number;
  /** 이름과 차이가 칸에 들 때까지만 커진다. */
  maxScale: number;
  onPress: (id: number) => void;
};

function BestPick({ row: { brawler, diff }, width, maxScale, onPress }: BestPickProps) {
  // 오른 브롤러만 받으므로 늘 있다
  const compared = formatPercentPoint(diff!);
  return (
    <Pressable
      role="link"
      aria-label={`${brawler.name}, 전체 대비 ${compared}`}
      onPress={() => onPress(brawler.id)}
      style={({ pressed }) => [styles.pick, { width: width + 2 * SPREAD }, pressed && styles.pressed]}
    >
      <BrawlerAvatar decorative size="column" name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />
      <Text type="label" lines={1} maxScale={maxScale}>{brawler.name}</Text>
      <View style={styles.diff}>
        <Text type="win-rate-diff" color="up" maxScale={maxScale}>{compared}</Text>
      </View>
    </Pressable>
  );
}

function WaitingBestPick({ width, maxScale }: Pick<BestPickProps, "width" | "maxScale">) {
  const height = textStyles.label.lineHeight * Math.min(useFontScale(), Math.max(1, maxScale));
  return (
    <View style={[styles.waitingPick, { width }]}>
      <View style={styles.portrait}><Skeleton shape="fill" corner={6} /></View>
      <View style={[styles.line, { height }]}><Skeleton width="80%" height={12} /></View>
      <View style={[styles.line, { height }]}><Skeleton width="56%" height={12} /></View>
    </View>
  );
}

/** 누른 바탕이 칸 밖으로 번지는 폭. 누르는 자리도 이만큼 넓어 옆의 것과 맞닿는다. */
const SPREAD = space[4];

const styles = StyleSheet.create({
  card: { flexDirection: "row", minHeight: 156, borderRadius: radius[16], overflow: "hidden", backgroundColor: colors.surface },
  map: { width: TONE },
  side: { flex: 1, minWidth: 0 },
  words: { gap: space[2], paddingTop: space[12], paddingRight: space[12], paddingLeft: space[8] },
  /** 셋이 없으면 이름의 묶음이 세로 가운데에 선다. */
  alone: { flexGrow: 1, justifyContent: "center", paddingBottom: space[12] },
  mode: { flexDirection: "row", alignItems: "center", gap: space[4], minHeight: MODE_ICON },
  modeIcon: { width: MODE_ICON, height: MODE_ICON },
  modeName: { flexShrink: 1 },
  line: { justifyContent: "center" },
  meta: { flexDirection: "row", flexWrap: "wrap" },
  // 시안의 줄은 칩 아래에 글자 밑선의 자리 3 이 더 있다
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[4], marginTop: space[4], paddingBottom: 3 },
  best: { gap: space[6], paddingTop: space[12], paddingRight: space[12], paddingBottom: space[12], paddingLeft: space[8] },
  picks: { flexDirection: "row", gap: space[8] },
  pick: { gap: space[2], margin: -SPREAD, padding: SPREAD, borderRadius: radius[12] },
  pressed: { backgroundColor: colors["surface-hover"] },
  // 폭 320 에서는 칸보다 길다. 기기의 글자는 부모의 폭에서 꺾이므로 카드의 오른쪽 여백만큼 더 준다
  diff: { marginRight: -space[12] },
  waitingPick: { gap: space[2] },
  // 브롤러 초상의 비율
  portrait: { aspectRatio: 1000 / 617 },
});
