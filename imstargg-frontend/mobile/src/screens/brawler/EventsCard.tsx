import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, useWindowDimensions, View, type HostInstance } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import { eventQueries } from "@/domains/event/queries";
import { formatPercentPoint } from "@/domains/statistics/compare";
import type { BrawlerResultStats, EventResultStatsItem } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { sameStatsFilter, statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { isRankedRange } from "@/domains/statistics/ranges";
import { bestEvents, fromRanked, fromRotation, type EventRow } from "@/features/best-events/bestEvents";
import { formatPercent } from "@/lib/format";
import { remainingLabel } from "@/lib/time";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { Chip } from "~/ds/Chip";
import { useFontScale } from "~/ds/fontScale";
import type { GameArtPath } from "~/ds/GameImage";
import { CONTENT_MAX } from "~/ds/Gutter";
import { ModeTile } from "~/ds/ModeTile";
import { useDelayed } from "~/ds/motion";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { columnWidth, LAST_RATE_DIFF_WIDTH, type TableColumn } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { motion, sizes, space } from "~/ds/tokens";
import { useNow } from "~/platform/useNow";
import { useRetry, type Retry } from "~/platform/useRetry";
import { CardFailure } from "./CardFailure";
import { eventHref } from "./eventHref";

/** 펼치기 전에 보이는 줄. */
const COUNT = 3;
const COLUMNS = [
  { key: "name", title: "이벤트", width: "fill" },
  { key: "winRate", title: "승률", width: LAST_RATE_DIFF_WIDTH },
] as const satisfies readonly TableColumn[];

/** 이름 칸에서 글자 밖의 것: 왼쪽 12 · 모드 그림 24 · 사이 8 · 오른쪽 4. */
const BESIDE_NAME = 48;
/** 1배에서 잰 '바운티 · 16시간 남음' 의 폭 108 과, 안드로이드가 글자 크기를 px 로 올림해 늘어나는 1. */
const MODE_AND_TIME = 109;

/** 제목 뒤에 적는, 견주는 이벤트의 종류. */
const CHIPS = {
  trophy: { image: "/assets/icon_trophy.webp", text: "현재 진행 중" },
  ranked: { image: "/assets/icon_ranked_front.png", text: "경쟁전 맵" },
} as const satisfies Record<string, { image: GameArtPath; text: string }>;

type Props = {
  brawler: Brawler;
  /** 패치를 모르거나 하나도 없으면 null. */
  filter: StatsFilter | null;
  /** 받는 중이면 undefined. */
  patches: StatsPatch[] | undefined;
  /** 패치 목록을 받지 못했다. */
  blocked: Retry<unknown> | null;
  titleRef?: Ref<HostInstance>;
};

/** 고른 구간에서 할 수 있는 이벤트 가운데 이 브롤러의 승률이 평소보다 높은 것. */
export function EventsCard({ brawler, filter, patches, blocked, titleRef }: Props): ReactNode {
  if (filter && patches) return <BestEventsCard brawler={brawler} filter={filter} patches={patches} titleRef={titleRef} />;
  let body: ReactNode;
  if (patches) body = <StateView type="preparing" message="통계를 준비하고 있어요" />;
  else body = blocked ? <CardFailure {...blocked} /> : <WaitingEvents />;
  return <EventsPanel titleRef={titleRef}>{body}</EventsPanel>;
}

type BestEventsProps = { brawler: Brawler; filter: StatsFilter; patches: StatsPatch[]; titleRef?: Ref<HostInstance> };

function BestEventsCard({ brawler, filter, patches, titleRef }: BestEventsProps) {
  const router = useRouter();
  const { best, shownFilter, busy, failure } = useBestEvents(brawler.id, filter);
  let body: ReactNode;
  /** 보이는 것의 구간. 앞 표를 두고 받는 동안에는 앞 구간이다. */
  let shownRange = filter.tierRange;
  if (failure) body = <CardFailure {...failure} />;
  else if (!best || (busy && best.type !== "rows")) body = <WaitingEvents />;
  else if (best.type === "insufficient") body = <StateView type="insufficient" message="데이터가 부족해요" />;
  else if (best.type === "none") body = <StateView type="no-result" message="평소보다 승률이 높은 이벤트가 없어요" />;
  else {
    shownRange = shownFilter.tierRange;
    body = <EventRows rows={best.rows} filter={shownFilter} patches={patches} busy={busy} onPress={(href) => router.navigate(href)} />;
  }
  return <EventsPanel titleRef={titleRef} ranked={isRankedRange(shownRange)}>{body}</EventsPanel>;
}

/** 한 조건의 두 통계. */
type Stats = { filter: StatsFilter; overall: BrawlerResultStats; byEvent: EventResultStatsItem[] };

/** 이 조건에서 견준 것. 셋이 모두 올 때까지 앞 조건에서 견준 것을 둔다. */
function useBestEvents(brawlerId: number, filter: StatsFilter) {
  const overall = useRetry(useQuery(statsQueries.brawlerResult(null, filter)));
  const byEvent = useRetry(useQuery(statsQueries.eventResult(brawlerId, filter)));
  const isRanked = isRankedRange(filter.tierRange);
  const rotation = useRetry(useQuery({ ...eventQueries.rotation(), enabled: !isRanked }));
  const ranked = useRetry(useQuery({ ...eventQueries.ranked(), enabled: isRanked }));
  const playable = isRanked ? ranked : rotation;

  // 두 통계가 따로 온다. 조건과 한데 묶어 두어야 다른 조건끼리 뺀 차이가 비치지 않는다
  const [kept, setKept] = useState<Stats | null>(null);
  const isKept = kept !== null && sameStatsFilter(kept.filter, filter);
  if (overall.data && byEvent.data && playable.data && !(isKept && kept.overall === overall.data && kept.byEvent === byEvent.data)) {
    setKept({ filter, overall: overall.data, byEvent: byEvent.data });
  }

  const best = useMemo(() => {
    if (!kept) return null;
    const events = isRankedRange(kept.filter.tierRange) ? ranked.data && fromRanked(ranked.data) : rotation.data && fromRotation(rotation.data);
    const row = kept.overall.items.find((item) => item.brawler?.id === brawlerId);
    return events ? bestEvents(events, kept.byEvent, row?.winRate ?? null) : null;
  }, [kept, ranked.data, rotation.data, brawlerId]);

  const missed = [overall, byEvent, playable].filter(({ offline, failed }) => offline || failed);
  return {
    best,
    shownFilter: kept?.filter ?? filter,
    busy: kept !== null && !isKept,
    /** 버튼 하나가 받지 못한 것을 모두 다시 받는다. */
    failure:
      missed.length > 0
        ? { offline: missed.some(({ offline }) => offline), retrying: missed.some(({ retrying }) => retrying), retry: () => missed.forEach(({ retry }) => retry()) }
        : null,
  };
}

type PanelProps = { titleRef?: Ref<HostInstance>; /** 경쟁전 맵끼리 견준다. 견주는 것이 없으면 비운다. */ ranked?: boolean; children: ReactNode };

/** 제목과 견주는 이벤트의 종류. */
export function EventsPanel({ titleRef, ranked, children }: PanelProps): ReactNode {
  const chip = CHIPS[ranked ? "ranked" : "trophy"];
  return (
    <Card flush title="잘 맞는 이벤트" titleRef={titleRef} titleAfter={ranked === undefined ? null : <Chip image={chip.image}>{chip.text}</Chip>}>
      {children}
    </Card>
  );
}

type RowsProps = {
  rows: readonly EventRow[];
  /** 이 줄들을 견준 조건. 이벤트 상세로 가져간다. */
  filter: StatsFilter;
  patches: StatsPatch[];
  /** 다른 조건을 받는 동안의 앞 줄. */
  busy: boolean;
  onPress: (href: string) => void;
};

/** 표와, 줄이 셋보다 많을 때의 더 보기. */
export function EventRows({ rows, filter, patches, busy, onPress }: RowsProps): ReactNode {
  const [open, setOpen] = useState(false);
  const dim = useDelayed(busy, motion["delay-busy"]);
  // 줄마다 달라지지 않게 한 번 정한다. 이름의 첫 글자만 남기느니 앞의 그림으로 안다
  const scale = useFontScale();
  const tableWidth = Math.min(useWindowDimensions().width, CONTENT_MAX) - 2 * sizes["gutter-mobile"];
  const modeFits = tableWidth - columnWidth(LAST_RATE_DIFF_WIDTH, scale) - BESIDE_NAME >= MODE_AND_TIME * scale;
  const more = rows.length - COUNT;
  const shown = open ? rows : rows.slice(0, COUNT);
  return (
    <View aria-busy={busy}>
      <TableHead columns={COLUMNS} busy={busy} />
      {shown.map((row, i) => (
        <EventLine key={row.event.id} row={row} modeFits={modeFits} dim={dim} last={more <= 0 && i === shown.length - 1} onPress={() => onPress(eventHref(row.event.id, filter, patches))} />
      ))}
      {more > 0 ? (
        <View style={styles.more}>
          <Button variant="secondary" onPress={() => setOpen(!open)}>{open ? "이벤트 접기" : `이벤트 ${more}개 더 보기`}</Button>
        </View>
      ) : null}
    </View>
  );
}

type LineProps = { row: EventRow; /** 모드 이름과 남은 시간이 함께 든다. */ modeFits: boolean; dim: boolean; last: boolean; onPress: () => void };

function EventLine({ row: { event, endTime, winRate, diff }, modeFits, dim, last, onPress }: LineProps) {
  const { mode, mapName } = event;
  const now = useNow();
  const left = endTime && remainingLabel(endTime, now);
  const rate = formatPercent(winRate);
  const compared = `전체 대비 ${formatPercentPoint(diff)}`;
  return (
    <TableRow
      columns={COLUMNS}
      label={[mapName, mode?.name, left, `승률 ${rate}`, compared].filter(Boolean).join(", ")}
      onPress={onPress}
      dim={dim}
      last={last}
      cells={{
        name: <NameCell leading={<ModeTile mode={mode?.colorKey ?? null} iconUrl={mode?.iconImageUrl} />} name={mapName} sub={<ModeAndTime mode={modeFits || !left ? mode?.name : undefined} left={left} />} />,
        winRate: (
          <View style={styles.end}>
            <NumberCell strong>{rate}</NumberCell>
            <Text type="data" color={dim ? "ink-3" : "ink-2"} lines={1}>{compared}</Text>
          </View>
        ),
      }}
    />
  );
}

/** 긴 모드의 이름은 줄어들고 남은 시간은 온전하다. */
const ModeAndTime = ({ mode, left }: { mode: string | undefined; left: string | null }) => (
  <View style={styles.sub}>
    {mode ? <Text type="data" color="ink-3" lines={1} style={styles.mode}>{mode}</Text> : null}
    {/* 글의 처음에 선 보통 빈칸은 사라진다 */}
    {left ? <Text type="data" color="ink-3" lines={1}>{mode ? `\u00a0· ${left}` : left}</Text> : null}
  </View>
);

/** 줄마다의 이름의 폭. */
const NAMES = [72, 60, 84];

/** 표가 올 자리. 줄이 셋보다 많은 브롤러의 아래가 밀리지 않게 더 보기의 자리까지 비운다. */
export function WaitingEvents(): ReactNode {
  const around = { paddingVertical: 3 * useFontScale() };
  return (
    <View testID="waiting-events" aria-busy>
      <TableHead columns={COLUMNS} />
      {NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={COLUMNS}
          cells={{
            name: (
              <NameCell
                leading={<Skeleton shape="avatar" width={24} height={24} />}
                name={<View style={[around, { maxWidth }]}><Skeleton height={14} /></View>}
                sub={<View style={[around, { maxWidth: 108 }]}><Skeleton height={12} /></View>}
              />
            ),
            winRate: (
              <View style={styles.end}>
                <View style={around}><Skeleton width={44} height={14} /></View>
                <View style={around}><Skeleton width={92} height={12} /></View>
              </View>
            ),
          }}
        />
      ))}
      <View style={styles.moreSlot} />
    </View>
  );
}

const styles = StyleSheet.create({
  end: { alignItems: "flex-end" },
  sub: { flexDirection: "row" },
  mode: { flexShrink: 1 },
  more: { alignItems: "center", paddingTop: space[4], paddingBottom: space[12] },
  moreSlot: { height: space[4] + sizes["control-h"] + space[12] },
});
