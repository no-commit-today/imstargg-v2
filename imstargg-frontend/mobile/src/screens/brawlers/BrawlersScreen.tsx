import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type HostInstance, type ListRenderItemInfo } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { BRAWLER_ROLE_ORDER, roleLabel } from "@/domains/brawler/labels";
import { DEFAULT_BRAWLER_SORT, filterBrawlerRows, sortBrawlerRows, type BrawlerSortKey, type BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { hasFinalConsonant } from "@/lib/korean";
import { routes } from "@/lib/routes";
import type { TableSort } from "@/lib/sort";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { useDelayed } from "~/ds/motion";
import { SearchField } from "~/ds/SearchField";
import { Select, type SelectOption } from "~/ds/Select";
import { StateView } from "~/ds/StateView";
import { TableHead } from "~/ds/table/TableHead";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { motion, sizes, space } from "~/ds/tokens";
import { brawlerColumns, pickRateFits, type BrawlerColumn } from "~/features/brawler-table/brawlerColumns";
import { LoadingRows } from "~/features/brawler-table/LoadingRows";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenList } from "~/features/screen/ScreenList";
import { StatsFilterBar } from "~/features/stats-filter/StatsFilterBar";
import { StatsMetaLine, WaitingStatsMetaLine } from "~/features/stats-meta/StatsMetaLine";
import { BrawlerRow } from "./BrawlerRow";
import { useBrawlerStats } from "./useBrawlerStats";

const ALL = "ALL";
const ROLES: readonly SelectOption<BrawlerRole | typeof ALL>[] = [
  { value: ALL, label: "전체 역할", closedLabel: "역할" },
  ...BRAWLER_ROLE_ORDER.map((value) => ({ value, label: roleLabel(value) })),
];
/** 이 표에 열이 있는 정렬. */
type SortKey = BrawlerSortKey & BrawlerColumn;
/** 처음 정렬은 티어라 이 표에도 열이 있다. */
const DEFAULT_SORT = DEFAULT_BRAWLER_SORT as TableSort<SortKey>;
/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

const keyOf = ({ brawler }: BrawlerStatsRow) => String(brawler.id);

/** 브롤러 목록 화면. 조건마다의 통계를 표로 보인다. */
export function BrawlersScreen(): ReactNode {
  const client = useQueryClient();
  const router = useRouter();
  const [tierRange, setTierRange] = useState(DEFAULT_TIER_RANGE);
  /** 고르지 않았으면 null 이다. 앱을 켜 둔 채 새 패치가 등록되면 그 패치로 옮겨 간다. */
  const [pickedPatch, setPickedPatch] = useState<string | null>(null);
  const [role, setRole] = useState<BrawlerRole | null>(null);
  const [name, setName] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
  const { patches, patchDate, stats, shown, busy, preparing } = useBrawlerStats(tierRange, pickedPatch);

  const { width } = useWindowDimensions();
  const showPickRate = pickRateFits(Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"], useFontScale());
  // 고른 정렬은 남아 있다가 열과 함께 돌아온다
  const shownSort = !showPickRate && sort.key === "pickRate" ? DEFAULT_SORT : sort;
  const all = shown?.rows ?? NONE;
  const rows = useMemo(() => sortBrawlerRows(filterBrawlerRows(all, { role, query: name }), shownSort), [all, role, name, shownSort]);
  const count = rows.length;

  const blocked = stats.offline || stats.failed;
  // 앞 표에 맞는 줄이 없었으면 새 조건을 받는 동안 없다고 하지 않는다
  const loading = !preparing && !blocked && count === 0 && (busy || !shown);

  const dim = useDelayed(busy, motion["delay-busy"]);
  const { expanded, toggle } = useExpandedRows();
  const openBrawler = useCallback((id: number) => router.navigate(routes.brawler(id)), [router]);
  const { filter = null, showBan = false } = shown ?? {};
  const renderBrawler = useCallback(
    ({ item, index }: ListRenderItemInfo<BrawlerStatsRow>) =>
      filter && (
        <BrawlerRow
          row={item}
          filter={filter}
          showBan={showBan}
          showPickRate={showPickRate}
          waiting={dim}
          last={index === count - 1}
          open={expanded.has(keyOf(item))}
          onToggle={toggle}
          onPress={openBrawler}
        />
      ),
    [filter, showBan, showPickRate, dim, count, expanded, toggle, openBrawler],
  );

  const search = useRef<HostInstance>(null);
  const [searching, setSearching] = useState(false);
  /** 이름을 적는 줄의 자리. */
  const [nameY, setNameY] = useState(0);
  const clearName = () => {
    setName("");
    search.current?.focus();
  };
  const reset = () => {
    setTierRange(DEFAULT_TIER_RANGE);
    setPickedPatch(null);
    setRole(null);
  };

  if (patches.offline || patches.failed) {
    // 사라지는 칸은 초점이 나갔다고 알려 주지 않는다
    if (searching) setSearching(false);
    return <ScreenFailure retrying={patches.retrying} onRetry={patches.retry} />;
  }

  let foot: ReactNode;
  if (preparing) foot = <StateCard type="preparing" message="통계를 준비하고 있어요" />;
  else if (blocked) {
    foot = (
      <StateCard
        type={stats.offline ? "offline" : "error"}
        message={stats.offline ? "인터넷에 연결되지 않았어요" : "통계를 불러오지 못했어요"}
        action={<Button variant="secondary" busy={stats.retrying} onPress={stats.retry}>다시 시도</Button>}
      />
    );
  } else if (loading) foot = <Gutter><LoadingRows showPickRate={showPickRate} /></Gutter>;
  else if (count === 0) foot = <NoMatch name={name.trim()} onClearName={clearName} onReset={reset} />;

  return (
    <ScreenList
      menu="brawlers"
      onRefresh={() => client.invalidateQueries()}
      data={rows}
      keyExtractor={keyOf}
      renderItem={renderBrawler}
      // 줄이 줄거나 키보드가 떠도 적는 칸이 보인다. 거르기 줄이 8 위라 그만큼만 남겨야 그 끝이 띠 아래에 비치지 않는다
      keepAt={searching || name ? nameY + space[4] : null}
      // 내린 채 구간이나 역할을 바꿔 줄이 줄면 스크롤이 위로 당겨져 누른 셀렉트가 달아난다
      reachable={nameY}
      head={
        <Gutter style={styles.head}>
          <StatsFilterBar tierRange={tierRange} onTierRangeChange={setTierRange} patches={patches.data} patchDate={patchDate} onPatchDateChange={setPickedPatch}>
            <Select label="역할" value={role ?? ALL} options={ROLES} onValueChange={(next) => setRole(next === ALL ? null : next)} />
          </StatsFilterBar>
          <View
            testID="name-line"
            collapsable={false}
            onLayout={({ nativeEvent }) => setNameY(nativeEvent.layout.y)}
            onFocus={() => setSearching(true)}
            onBlur={() => setSearching(false)}
          >
            <SearchField ref={search} label="브롤러 이름 검색" placeholder="브롤러 이름" value={name} onValueChange={setName} />
          </View>
          {preparing || blocked ? null : (
            <View testID="stats-line" style={styles.stats}>
              {shown && !loading ? <StatsMetaLine battles={shown.battles} lastBattleAt={shown.lastBattleAt} /> : <WaitingStatsMetaLine width={208} />}
            </View>
          )}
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

/** 표의 자리에 서는 상태. */
const StateCard = (props: ComponentProps<typeof StateView>) => (
  <Gutter>
    <Card flush><StateView {...props} /></Card>
  </Gutter>
);

/** 맞는 브롤러가 없을 때 표의 자리. 이름을 쳤으면 이름부터 말한다. */
function NoMatch({ name, onClearName, onReset }: { name: string; onClearName: () => void; onReset: () => void }) {
  const [message, action, onPress] = name
    ? [`‘${name}’${hasFinalConsonant(name) ? "과" : "와"} 일치하는 브롤러가 없어요`, "검색어 지우기", onClearName]
    : ["해당 조건에 통계 데이터가 없어요", "초기화", onReset];
  return <StateCard type="no-result" message={message} action={<Button variant="secondary" onPress={onPress}>{action}</Button>} />;
}

const styles = StyleSheet.create({
  head: { gap: space[4], paddingTop: space[16], paddingBottom: space[12] },
  stats: { alignItems: "flex-end", marginTop: space[8] },
});
