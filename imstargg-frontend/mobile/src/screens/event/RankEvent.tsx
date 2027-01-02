import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type ListRenderItemInfo } from "react-native";
import type { BrawlerRankStats } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { isDefaultStatsFilter, sameStatsFilter, statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_RANK_SORT, sortRankRows, toRankRows, type RankSortKey, type RankStatsRow } from "@/domains/statistics/rankRows";
import { routes } from "@/lib/routes";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { useDelayed } from "~/ds/motion";
import { rowHeight } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { motion, sizes, space } from "~/ds/tokens";
import { ScreenList } from "~/features/screen/ScreenList";
import { useRetry, type Retry } from "~/platform/useRetry";
import { LoadingRankRows } from "./LoadingRankRows";
import { MapHero, type HeroStats } from "./MapHero";
import { battlesFit, rankColumns, type RankColumn } from "./rankColumns";
import { RankRow } from "./RankRow";
import { FailureCard, NoStatsCard, StateCard } from "./StateCard";
import type { ShownEvent } from "./useEvent";
import { useStatsFilterState, type InitialFilter } from "./useStatsFilterState";

type Props = { shown: ShownEvent; initial: InitialFilter; onRefresh: () => Promise<unknown> };

/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

const keyOf = ({ brawler }: RankStatsRow) => String(brawler.id);

/** 순위로 겨루는 이벤트의 상세. */
export function RankEvent({ shown, initial, onRefresh }: Props): ReactNode {
  const router = useRouter();
  const { patches, filter, preparing, blocked, reset, bar } = useStatsFilterState(initial);
  const { stats, table, busy } = useRankStats(shown.event.id, filter, patches);
  const [sort, setSort] = useState(DEFAULT_RANK_SORT);

  const scale = useFontScale();
  const { width } = useWindowDimensions();
  const showBattles = battlesFit(Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"], scale);
  // 고른 정렬은 남아 있다가 열과 함께 돌아온다
  const shownSort = !showBattles && sort.key === "battleCount" ? DEFAULT_RANK_SORT : sort;
  const all = table?.rows ?? NONE;
  const rows = useMemo(() => sortRankRows(all, shownSort), [all, shownSort]);
  const count = rows.length;

  const failure = blocked ?? (stats.offline || stats.failed ? stats : null);
  // 앞 결과가 0줄이었으면 새 조건을 받는 동안 없다고 하지 않는다
  const loading = !preparing && !failure && count === 0 && (busy || !table);

  const dim = useDelayed(busy, motion["delay-busy"]);
  const openBrawler = useCallback((id: number) => router.navigate(routes.brawler(id)), [router]);
  const renderRank = useCallback(
    ({ item, index }: ListRenderItemInfo<RankStatsRow>) => <RankRow row={item} showBattles={showBattles} waiting={dim} last={index === count - 1} onPress={openBrawler} />,
    [showBattles, dim, count, openBrawler],
  );

  /** 셀렉트가 끝나는 자리. */
  const [barEnd, setBarEnd] = useState(0);

  let foot: ReactNode;
  // 패치가 없으면 통계를 부르지 않는다. 부르지 않은 조회는 연결이 끊길 때 연결 없음이 되므로 준비 중을 먼저 본다
  if (preparing) foot = <StateCard type="preparing" message="통계를 준비하고 있어요" />;
  else if (failure) foot = <FailureCard {...failure} />;
  else if (loading) foot = <Gutter><LoadingRankRows showBattles={showBattles} /></Gutter>;
  else if (count === 0) foot = <NoStatsCard isDefault={isDefaultStatsFilter(filter, patches)} onReset={reset} />;

  let heroStats: HeroStats | "waiting" | null = null;
  if (loading) heroStats = "waiting";
  else if (table && count > 0) heroStats = { battles: null, lastBattleAt: table.lastBattleAt, best: NONE };

  return (
    <ScreenList
      menu="events"
      parent
      onRefresh={onRefresh}
      data={rows}
      keyExtractor={keyOf}
      renderItem={renderRank}
      rowHeight={rowHeight(scale)}
      // 0줄이나 실패는 표보다 짧다. 내린 채 바꾸면 스크롤이 위로 당겨져 누른 셀렉트가 달아난다
      reachable={bar ? barEnd : undefined}
      head={
        <Gutter style={styles.head}>
          <MapHero shown={shown} tracked stats={heroStats} withBest={false} onPressBrawler={openBrawler} />
          {bar ? <View collapsable={false} onLayout={({ nativeEvent: { layout } }) => setBarEnd(layout.y + layout.height)}>{bar}</View> : null}
        </Gutter>
      }
      renderSticky={
        loading || count > 0
          ? (stuck) => <TableHead<RankColumn, RankSortKey> columns={rankColumns(showBattles)} sort={shownSort} onSort={setSort} busy={busy && !loading} stuck={stuck} />
          : undefined
      }
      foot={foot}
    />
  );
}

/** 보이는 표. 모두 한 조건의 것이다. */
interface ShownRanks {
  rows: RankStatsRow[];
  /** 이 패치가 목록에서 사라졌으면 null. */
  lastBattleAt: string | null;
}

interface RankStats {
  /** 이 조건의 통계. 받지 못한 것과 다시 시도는 이것으로 본다. */
  stats: Retry<unknown>;
  /** 다른 조건을 받는 동안에는 앞 조건의 것이다. 처음 받는 중이거나 받지 못했거나 패치가 없으면 null. */
  table: ShownRanks | null;
  /** 다른 조건을 받는 동안 앞 조건의 표를 보인다. */
  busy: boolean;
}

/** 고른 조건의 순위형 통계. */
function useRankStats(eventId: number, filter: StatsFilter | null, patches: readonly StatsPatch[]): RankStats {
  const query = useQuery(statsQueries.brawlerRank(eventId, filter));
  const stats = useRetry(query);

  // keepPreviousData 는 화면에 알리지 않은 답까지 앞의 것으로 쳐서, 어느 조건의 값인지 따로 적으면 어긋난다
  const { data } = query;
  const [kept, setKept] = useState<{ filter: StatsFilter; data: BrawlerRankStats[] } | null>(null);
  const isKept = kept !== null && sameStatsFilter(kept.filter, filter);
  if (filter && data && !(isKept && kept.data === data)) setKept({ filter, data });

  const items = kept?.data;
  const rows = useMemo(() => toRankRows(items ?? NONE), [items]);
  // 패치가 모두 사라져도 앞 조건의 값은 남아 있다
  const table =
    filter && kept && !stats.offline && !stats.failed
      ? { rows, lastBattleAt: patches.find((patch) => patch.patchDate === kept.filter.patchDate)?.lastBattleAt ?? null }
      : null;
  return { stats, table, busy: table !== null && !isKept };
}

const styles = StyleSheet.create({ head: { gap: space[12], paddingVertical: space[12] } });
