import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type HostInstance, type ListRenderItemInfo } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { PlayerSeasonType } from "@/domains/statistics/api";
import { statsQueries } from "@/domains/statistics/queries";
import {
  DEFAULT_OWNED_SORT,
  filterOwnedRows,
  joinOwnedWithSeason,
  roleTotals,
  sortOwnedRows,
  type OwnedRow,
  type OwnedSortKey,
} from "@/features/owned-brawlers/ownedRows";
import { isNotFound } from "@/lib/http/errors";
import { hasFinalConsonant } from "@/lib/korean";
import { routes } from "@/lib/routes";
import { nextSortOrder, type TableSort } from "@/lib/sort";
import { Button, IconButton } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { SegmentedControl } from "~/ds/choices";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { useDelayed } from "~/ds/motion";
import { SearchField } from "~/ds/SearchField";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { NameCell } from "~/ds/table/cells";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { colors, motion, radius, sizes, space } from "~/ds/tokens";
import type { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { useRetry, type Retry } from "~/platform/useRetry";
import { ownedBrawlers, playerPercentile, playerProfile } from "~/queries/player";
import { brawlPassSeasons, rankedSeasons } from "~/queries/season";
import { OWNED_COLUMNS, powerFits, type OwnedColumn } from "./brawlers/ownedColumns";
import { OwnedBrawlerRow } from "./brawlers/OwnedBrawlerRow";
import { RoleFilter } from "./brawlers/RoleFilter";
import { TabRows } from "./TabScreen";

const TYPES = [
  { value: "trophy", label: "트로피전" },
  { value: "ranked", label: "경쟁전" },
] as const;
const SORTS: readonly { value: OwnedSortKey; label: string }[] = [
  { value: "battles", label: "전투" },
  { value: "winRate", label: "승률" },
  { value: "trophies", label: "트로피" },
  { value: "power", label: "파워레벨" },
  { value: "rarity", label: "희귀도" },
  { value: "name", label: "이름" },
  { value: "latest", label: "최신순" },
];
/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

type Props = {
  /** normalizeTag 한 것. */
  tag: string;
  /** 화면이 한 번 부른 것. */
  staleTime: ReturnType<typeof useFreshOnOpen>;
};

const keyOf = ({ brawler }: OwnedRow) => String(brawler.id);

/** 브롤러 탭. 보유 브롤러에 고른 시즌의 전투와 승률을 이어 보인다. */
export function BrawlersTab({ tag, staleTime }: Props): ReactNode {
  const router = useRouter();
  const [type, setType] = useState<PlayerSeasonType>("trophy");
  const [picked, setPicked] = useState<number | null>(null);
  const [role, setRole] = useState<BrawlerRole | null>(null);
  const [name, setName] = useState("");
  const [sort, setSort] = useState<TableSort<OwnedSortKey>>(DEFAULT_OWNED_SORT);
  const { owned, seasons, season, blocked, loading, empty, busy, hasStats, all, percentiles } = useSeasonRows({ tag, staleTime }, type, picked);

  // 역할 칸이 없으면 거르지 않는다. 고른 역할은 남아 있다가 칸과 함께 돌아온다
  const shownRole = hasStats && !empty ? role : null;
  const rows = useMemo(() => sortOwnedRows(filterOwnedRows(all, { role: shownRole, query: name }), sort), [all, shownRole, name, sort]);
  const count = rows.length;

  const scale = useFontScale();
  const { width } = useWindowDimensions();
  const fits = powerFits(Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"], scale);
  const dim = useDelayed(busy, motion["delay-busy"]);
  const { expanded, toggle } = useExpandedRows();
  const openBrawler = useCallback((id: number) => router.navigate(routes.brawler(id)), [router]);
  const renderBrawler = useCallback(
    ({ item, index }: ListRenderItemInfo<OwnedRow>) => (
      <OwnedBrawlerRow
        row={item}
        hasStats={hasStats}
        trophyPercentile={percentiles?.[item.brawler.id]}
        waiting={dim}
        last={index === count - 1}
        open={expanded.has(keyOf(item))}
        powerFits={fits}
        onToggle={toggle}
        onPress={openBrawler}
      />
    ),
    [hasStats, percentiles, dim, count, expanded, fits, toggle, openBrawler],
  );

  const search = useRef<HostInstance>(null);
  const [searching, setSearching] = useState(false);
  /** 이름을 적는 줄의 자리. */
  const [nameY, setNameY] = useState(0);
  const clearName = () => {
    setName("");
    search.current?.focus();
  };

  const ownedBlocked = isBlocked(owned);
  let roles: ReactNode;
  if (ownedBlocked) roles = <Failed what="보유 브롤러를" query={owned} />;
  else if (blocked) roles = <Failed what="통계를" query={blocked} />;
  else if (loading) roles = <LoadingRole />;
  else if (empty) roles = <Card flush><StateView type="empty" message="이 시즌 통계 데이터가 없어요" /></Card>;
  else roles = <RoleFilter totals={roleTotals(all)} value={role} onValueChange={setRole} busy={busy} />;

  let foot: ReactNode;
  if (!ownedBlocked && loading) foot = <LoadingRows powerFits={fits} />;
  else if (!ownedBlocked && count === 0) foot = <NoMatch name={name.trim()} onClearName={clearName} onClearRole={() => setRole(null)} />;

  const descending = sort.order === "descending";
  return (
    <TabRows
      data={loading ? NONE : rows}
      keyExtractor={keyOf}
      renderItem={renderBrawler}
      // 줄이 줄거나 키보드가 떠도 적는 칸이 보인다
      keepAt={searching || name ? nameY : null}
      // 놓을 때 내용이 짧아 당겨지면, 그 순간 연 정렬 목록이 셀렉트와 어긋난다
      reachable={nameY}
      head={
        <Gutter style={styles.head}>
          <View style={styles.line}>
            <View style={styles.fill}>
              <SegmentedControl
                label="전투 유형"
                fill
                options={TYPES}
                value={type}
                onValueChange={(next) => {
                  setType(next);
                  setPicked(null);
                }}
              />
            </View>
            {season !== null ? (
              <Select
                label="시즌"
                options={(seasons.data ?? NONE).map((one) => ({ value: String(one), label: `시즌 ${one}` }))}
                value={String(season)}
                onValueChange={(next) => setPicked(Number(next))}
              />
            ) : seasons.data || blocked ? null : (
              <Skeleton shape="avatar" width={SEASON_WIDTH} height={sizes["control-h-dense"]} corner={12} />
            )}
          </View>
          <View testID="name-line" collapsable={false} style={styles.line} onLayout={({ nativeEvent }) => setNameY(nativeEvent.layout.y)}>
            <View style={styles.fill} onFocus={() => setSearching(true)} onBlur={() => setSearching(false)}>
              <SearchField ref={search} label="브롤러 이름 검색" placeholder="브롤러 이름" value={name} onValueChange={setName} />
            </View>
            <View style={styles.sort}>
              <Select label="정렬" size="field" options={SORTS} value={sort.key} onValueChange={(key) => setSort({ key, order: "descending" })} />
              <IconButton
                icon={descending ? "arrow-down-wide-narrow" : "arrow-up-narrow-wide"}
                label={`정렬 방향, ${descending ? "내림차순" : "오름차순"}`}
                color={descending ? "ink" : "ink-2"}
                filled={descending}
                onPress={() => setSort({ key: sort.key, order: nextSortOrder(sort.order) })}
              />
            </View>
          </View>
          {roles}
        </Gutter>
      }
      renderSticky={
        !ownedBlocked && (loading || count > 0)
          ? (stuck) => <TableHead<OwnedColumn, OwnedSortKey> columns={OWNED_COLUMNS} sort={sort} onSort={setSort} busy={busy} stuck={stuck} />
          : undefined
      }
      foot={foot}
    />
  );
}

/** 보유 브롤러에 고른 시즌의 통계를 이은 줄과 그 상태. `picked` 가 없으면 최신 시즌이다. */
function useSeasonRows({ tag, staleTime }: Props, type: PlayerSeasonType, picked: number | null) {
  // 저장되기 전에 받은 보유 브롤러는 빈 목록이다. 불러온 뒤에도 남아 있으므로 받은 값으로 치지 않는다
  const ownedQuery = useQuery({ ...ownedBrawlers(tag), staleTime });
  const owned = useRetry({ ...ownedQuery, data: ownedQuery.data?.length ? ownedQuery.data : undefined });
  // 유형을 바꾸면 셀렉트가 바로 서게 둘 다 받는다
  const brawlPass = useRetry(useQuery(brawlPassSeasons()));
  const ranked = useRetry(useQuery(rankedSeasons()));
  const seasons = type === "trophy" ? brawlPass : ranked;
  const season = picked ?? seasons.data?.[0] ?? null;
  const query = useQuery({ ...statsQueries.playerSeasonStats(tag, type, season), staleTime, placeholderData: keepPreviousData });
  const stats = useRetry(query);
  const percentiles = useQuery({ ...playerPercentile(tag), staleTime }).data?.brawlerTrophies;
  // 받는 것은 화면이다
  const { data: profile } = useQuery({ ...playerProfile(tag), enabled: false });

  // 저장된 플레이어의 것을 새로 받고도 비었을 때만 정말 없는 것이다
  const none = profile && ownedQuery.isSuccess && !ownedQuery.isFetching ? NONE : undefined;
  const brawlers = owned.data ?? none;
  const noSeason = seasons.data?.length === 0;
  const noStats = isNotFound(query.error);
  // 시즌이 없으면 통계를 부르지 않는다. 부르지 않은 조회는 연결이 끊길 때 연결 없음이 된다
  const blocked = [seasons, ...(season === null || noStats ? [] : [stats])].find(isBlocked);
  /** 고른 시즌의 통계. 다른 시즌을 받는 동안에는 앞 시즌의 것이고, 아직 없거나 받지 못했으면 null 이다. */
  const items = season === null ? null : noStats ? NONE : (stats.data?.items ?? null);
  // 앞 시즌이 비어 있었으면 새 시즌을 받는 동안 없다고 하지 않는다
  const waitsForStats = !blocked && !noSeason && (items === null || (query.isPlaceholderData && items.length === 0));
  const loading = !brawlers || waitsForStats;
  return {
    owned,
    seasons,
    season,
    /** 받지 못한 것. 시즌 목록이거나 통계다. */
    blocked,
    loading,
    /** 이 시즌에 한 전투가 없다. */
    empty: noSeason || items?.length === 0,
    /** 다른 시즌을 받는 동안 앞 시즌의 줄을 보인다. */
    busy: !loading && items !== null && query.isPlaceholderData,
    hasStats: items !== null,
    // 이은 줄은 이름을 칠 때 그대로여야 남은 줄이 다시 그려지지 않는다
    all: useMemo(() => joinOwnedWithSeason(brawlers ?? NONE, items), [brawlers, items]),
    percentiles,
  };
}

const isBlocked = ({ offline, failed }: Pick<Retry<unknown>, "offline" | "failed">) => offline || failed;

/** 받지 못한 것이 올 자리. */
function Failed({ what, query: { offline, retrying, retry } }: { what: string; query: Pick<Retry<unknown>, "offline" | "retrying" | "retry"> }) {
  return (
    <Card flush>
      <StateView
        type={offline ? "offline" : "error"}
        message={offline ? "인터넷에 연결되지 않았어요" : `${what} 불러오지 못했어요`}
        action={<Button variant="secondary" busy={retrying} onPress={retry}>다시 시도</Button>}
      />
    </Card>
  );
}

/** 맞는 브롤러가 없을 때 표의 자리. 이름을 쳤으면 이름부터 말한다. */
function NoMatch({ name, onClearName, onClearRole }: { name: string; onClearName: () => void; onClearRole: () => void }) {
  const [message, action, onPress] = name
    ? [`‘${name}’${hasFinalConsonant(name) ? "과" : "와"} 일치하는 브롤러가 없어요`, "검색어 지우기", onClearName]
    : ["해당 조건에 통계 데이터가 없어요", "초기화", onClearRole];
  return (
    <Gutter>
      <Card flush>
        <StateView type="no-result" message={message} action={<Button variant="secondary" onPress={onPress}>{action}</Button>} />
      </Card>
    </Gutter>
  );
}

/** 접힌 역할 줄의 자리. */
const LoadingRole = () => (
  <View testID="loading-role" aria-busy style={styles.role}>
    <Skeleton width={56} />
    <Skeleton width={104} />
  </View>
);

/** 표의 여덟 줄. 머리는 진짜다. */
function LoadingRows({ powerFits }: { powerFits: boolean }) {
  const scale = useFontScale();
  const text = { paddingVertical: 3 * scale };
  return (
    <Gutter>
      <View testID="loading-brawlers" aria-busy>
        {Array.from({ length: 8 }, (_, i) => (
          <TableRow
            key={i}
            columns={OWNED_COLUMNS}
            last={i === 7}
            cells={{
              name: (
                <NameCell
                  leading={<Skeleton shape="portrait" />}
                  name={<View style={text}><Skeleton width={56} height={14} /></View>}
                  sub={<View style={text}><Skeleton width={powerFits ? 84 : 56} height={12} /></View>}
                />
              ),
              battles: <Skeleton width={28} />,
              winRate: <Skeleton width={44} />,
            }}
          />
        ))}
      </View>
    </Gutter>
  );
}

/** '시즌 31' 을 고른 셀렉트의 폭. */
const SEASON_WIDTH = 86;

const styles = StyleSheet.create({
  head: { gap: space[12], paddingTop: space[16], paddingBottom: space[12] },
  line: { flexDirection: "row", alignItems: "center", gap: space[8] },
  fill: { flex: 1 },
  sort: { flexDirection: "row", alignItems: "center", gap: space[4] },
  role: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 48,
    paddingHorizontal: space[16],
    borderRadius: radius[12],
    backgroundColor: colors.surface,
  },
});
