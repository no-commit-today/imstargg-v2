import { useRouter } from "expo-router";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type ListRenderItemInfo } from "react-native";
import { isDefaultStatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_RESULT_SORT, sortResultRows, type ResultSortKey, type ResultStatsRow } from "@/domains/statistics/resultRows";
import { routes } from "@/lib/routes";
import type { TableSort } from "@/lib/sort";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { useDelayed } from "~/ds/motion";
import { TableHead } from "~/ds/table/TableHead";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { motion, sizes, space } from "~/ds/tokens";
import { brawlerColumns, pickRateFits, type BrawlerColumn } from "~/features/brawler-table/brawlerColumns";
import { LoadingRows } from "~/features/brawler-table/LoadingRows";
import { HEADER_HEIGHT } from "~/features/screen/headerState";
import { ScreenList } from "~/features/screen/ScreenList";
import { MapHero } from "./MapHero";
import { ResultRow } from "./ResultRow";
import { FailureCard, NoStatsCard, StateCard } from "./StateCard";
import type { ShownEvent } from "./useEvent";
import { useResultStats } from "./useResultStats";
import { useStatsFilterState, type InitialFilter } from "./useStatsFilterState";

/** 이 표에 열이 있는 정렬. */
type SortKey = ResultSortKey & BrawlerColumn;
/** 처음 정렬은 티어라 이 표에도 열이 있다. */
const DEFAULT_SORT = DEFAULT_RESULT_SORT as TableSort<SortKey>;
/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

const keyOf = ({ brawler }: ResultStatsRow) => String(brawler.id);

type Props = { shown: ShownEvent; initial: InitialFilter; onRefresh: () => Promise<unknown> };

/** 승패로 겨루는 이벤트의 상세. */
export function ResultEvent({ shown, initial, onRefresh }: Props): ReactNode {
  const router = useRouter();
  const { patches, filter, preparing, blocked, reset, bar } = useStatsFilterState(initial);
  const stats = useResultStats(shown.event.id, filter, patches);
  const { shown: result, busy } = stats;
  const [sort, setSort] = useState(DEFAULT_SORT);

  const { width } = useWindowDimensions();
  const showPickRate = pickRateFits(Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"], useFontScale());
  // 고른 정렬은 남아 있다가 열과 함께 돌아온다
  const shownSort = !showPickRate && sort.key === "pickRate" ? DEFAULT_SORT : sort;
  const all = result?.rows ?? NONE;
  const rows = useMemo(() => sortResultRows(all, shownSort), [all, shownSort]);
  const count = rows.length;

  const failure = blocked ?? (stats.offline || stats.failed ? stats : null);
  // 앞 표가 0줄이었으면 새 조건을 받는 동안 없다고 하지 않는다
  const loading = !preparing && !failure && count === 0 && (busy || !result);

  const dim = useDelayed(busy, motion["delay-busy"]);
  const { expanded, toggle } = useExpandedRows();
  const openBrawler = useCallback((id: number) => router.navigate(routes.brawler(id)), [router]);
  const showBan = result?.showBan ?? false;
  const renderBrawler = useCallback(
    ({ item, index }: ListRenderItemInfo<ResultStatsRow>) => (
      <ResultRow
        row={item}
        showBan={showBan}
        showPickRate={showPickRate}
        waiting={dim}
        last={index === count - 1}
        open={expanded.has(keyOf(item))}
        onToggle={toggle}
        onPress={openBrawler}
      />
    ),
    [showBan, showPickRate, dim, count, expanded, toggle, openBrawler],
  );

  /** 머리의 카드가 끝나는 자리. 셋이 없어지면 그만큼 위다. */
  const [heroEnd, setHeroEnd] = useState(0);

  let foot: ReactNode;
  // 패치가 없으면 통계를 부르지 않는다. 부르지 않은 조회는 연결이 끊길 때 연결 없음이 되므로 실패보다 먼저 본다
  if (preparing) foot = <StateCard type="preparing" message="통계를 준비하고 있어요" />;
  else if (failure) foot = <FailureCard {...failure} />;
  else if (loading) foot = <Gutter><LoadingRows showPickRate={showPickRate} /></Gutter>;
  else if (result && count === 0) foot = <NoStatsCard isDefault={isDefaultStatsFilter(result.filter, patches)} onReset={reset} />;

  return (
    <ScreenList
      menu="events"
      parent
      onRefresh={onRefresh}
      data={rows}
      keyExtractor={keyOf}
      renderItem={renderBrawler}
      // 0줄이나 실패는 표보다 짧다. 내린 채 바꾸면 스크롤이 위로 당겨져 누른 셀렉트가 달아난다.
      // 그때 머리의 셋도 없어져 셀렉트가 그만큼 올라간다. 헤더에 가리지 않게 셀렉트가 헤더의 바로 아래에 올 때까지만 준다
      reachable={bar ? heroEnd + space[12] - HEADER_HEIGHT : undefined}
      head={
        <Gutter style={styles.head}>
          <View collapsable={false} onLayout={({ nativeEvent: { layout } }) => setHeroEnd(layout.y + layout.height)}>
            <MapHero shown={shown} tracked stats={loading ? "waiting" : count > 0 ? result : null} withBest onPressBrawler={openBrawler} />
          </View>
          {bar}
        </Gutter>
      }
      renderSticky={
        loading || count > 0
          ? (stuck) => <TableHead<BrawlerColumn, SortKey> columns={brawlerColumns(showPickRate)} sort={shownSort} onSort={setSort} busy={busy && !loading} stuck={stuck} />
          : undefined
      }
      foot={foot}
    />
  );
}

const styles = StyleSheet.create({ head: { gap: space[12], paddingVertical: space[12] } });
