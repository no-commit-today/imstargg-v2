import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type ListRenderItemInfo } from "react-native";
import { COUNTRY_CODES, COUNTRY_LABELS, type Country } from "@/domains/ranking/country";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { FilterBar } from "~/ds/FilterBar";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { useDelayed } from "~/ds/motion";
import { PageHead } from "~/ds/PageHead";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { rowHeight } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { Tabs } from "~/ds/Tabs";
import { motion, sizes, space, textStyles } from "~/ds/tokens";
import { PLAYER_RANKING_COLUMNS, PlayerRankingRow } from "~/features/ranking-row/PlayerRankingRow";
import { ScreenList } from "~/features/screen/ScreenList";
import { CLUB_RANKING_COLUMNS, clubMembersFit, ClubRankingRow, clubTagFits } from "./ClubRankingRow";
import { LoadingRows } from "./LoadingRows";
import type { Ranking, RankingTab, ShownRanking } from "./useRanking";

const TABS: readonly { key: RankingTab; label: string }[] = [
  { key: "players", label: "플레이어" },
  { key: "clubs", label: "클럽" },
  { key: "brawlers", label: "브롤러별" },
];
const DESCRIPTIONS: Record<RankingTab, string> = {
  players: "트로피가 가장 많은 플레이어 200명이에요",
  clubs: "트로피가 가장 많은 클럽 200곳이에요",
  brawlers: "브롤러마다 트로피가 가장 높은 플레이어 200명이에요",
};
const COUNTRIES = COUNTRY_CODES.map((value) => ({ value, label: COUNTRY_LABELS[value] }));
/** 그릴 때마다 새 배열이면 모든 줄이 다시 그려진다. */
const NONE: never[] = [];

/** 1배에서 잰 가장 긴 설명(브롤러별)의 폭. */
const LONGEST_DESCRIPTION = 277;
/** 1배에서 잰 탭 셋과 가장 긴 국가('글로벌')의 글자, 그리고 그 밖의 여백과 꺾쇠. */
const [TABS_AND_COUNTRY, BESIDE_TEXTS] = [166, 98];

/** 탭 셋과 국가가 한 줄에 줄지 않고 드는가. */
const countryFits = (width: number, scale: number) => TABS_AND_COUNTRY * scale + BESIDE_TEXTS <= width;

/** 세 탭의 머리가 함께 갖는 높이. 브롤러별의 설명만 두 줄이 되면 탭을 누를 때 누른 탭이 옮겨 간다. */
function headHeight(width: number, scale: number): number {
  const lines = LONGEST_DESCRIPTION * scale > width ? 2 : 1;
  return (textStyles["title-2"].lineHeight + textStyles.data.lineHeight * lines) * scale + space[2];
}

const tagOf = (ranking: Ranking) => ("player" in ranking ? ranking.player.tag : ranking.tag);

type Props = ShownRanking & {
  tab: RankingTab;
  onTabChange: (tab: RankingTab) => void;
  country: Country;
  onCountryChange: (country: Country) => void;
  onBrawlerChange: (id: number) => void;
  onRefresh: () => Promise<unknown>;
  /** 이 둘이 바뀌면 모든 줄이 다시 그려진다. */
  onPressPlayer: (tag: string) => void;
  onPressClub: (tag: string) => void;
};

/** 랭킹 세 탭이 함께 쓰는 목록. 탭마다 두면 옮길 때 내려 둔 자리와 읽기 초점을 잃는다. */
export function RankingList({ tab, onTabChange, country, onCountryChange, brawlers, brawler, onBrawlerChange, rankings, busy, failure, onRefresh, onPressPlayer, onPressClub }: Props): ReactNode {
  const scale = useFontScale();
  const { width } = useWindowDimensions();
  const inner = Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"];
  const isBeside = tab !== "brawlers" && countryFits(inner, scale);
  const showTag = clubTagFits(inner, scale);
  const showMembersWord = clubMembersFit(inner, scale);
  const columns = tab === "clubs" ? CLUB_RANKING_COLUMNS : PLAYER_RANKING_COLUMNS;

  // 앞 결과가 0줄이었으면 새 조건을 받는 동안 없다고 하지 않는다
  const loading = !failure && (!rankings || (busy && rankings.length === 0));
  const rows = rankings ?? NONE;
  const count = rows.length;
  const dim = useDelayed(busy, motion["delay-busy"]);
  const renderRanking = useCallback(
    ({ item, index }: ListRenderItemInfo<Ranking>) => {
      const shape = { dim, last: index === count - 1 };
      return "player" in item ? <PlayerRankingRow ranking={item} {...shape} onPress={onPressPlayer} /> : <ClubRankingRow ranking={item} showTag={showTag} showMembersWord={showMembersWord} {...shape} onPress={onPressClub} />;
    },
    [dim, count, showTag, showMembersWord, onPressPlayer, onPressClub],
  );
  const brawlerOptions = useMemo(() => brawlers?.map(({ id, name, pinImageUrl }) => ({ value: String(id), label: name, image: pinImageUrl })), [brawlers]);
  /** 탭과 셀렉트가 끝나는 자리. */
  const [controlsEnd, setControlsEnd] = useState(0);

  let foot: ReactNode;
  if (failure) {
    foot = (
      <StateCard
        type={failure.offline ? "offline" : "error"}
        message={failure.offline ? "인터넷에 연결되지 않았어요" : "랭킹을 불러오지 못했어요"}
        action={<Button variant="secondary" busy={failure.retrying} onPress={failure.retry}>다시 시도</Button>}
      />
    );
  } else if (loading) foot = <Gutter><LoadingRows columns={columns} /></Gutter>;
  else if (count === 0) foot = <StateCard type="empty" message="랭킹 기록이 없어요" />;

  const byCountry = <Select label="국가" value={country} options={COUNTRIES} onValueChange={onCountryChange} />;
  let byBrawler: ReactNode;
  if (tab === "brawlers") {
    if (brawler && brawlerOptions) byBrawler = <Select label="브롤러" value={String(brawler.id)} options={brawlerOptions} onValueChange={(id) => onBrawlerChange(Number(id))} />;
    else if (!brawlers && !failure) byBrawler = <View aria-busy><Skeleton shape="avatar" width={88} height={sizes["control-h-dense"]} corner={12} /></View>;
  }
  return (
    <ScreenList
      menu="rankings"
      onRefresh={onRefresh}
      data={rows}
      keyExtractor={tagOf}
      renderItem={renderRanking}
      rowHeight={rowHeight(scale)}
      reachable={controlsEnd}
      head={
        <Gutter style={styles.head}>
          <View style={{ minHeight: headHeight(inner, scale) }}>
            <PageHead title="트로피 랭킹" description={DESCRIPTIONS[tab]} />
          </View>
          <View collapsable={false} style={styles.controls} onLayout={({ nativeEvent: { layout } }) => setControlsEnd(layout.y + layout.height)}>
            <View style={styles.tabs}>
              <Tabs label="랭킹 종류" layout="start" items={TABS} current={tab} onPress={onTabChange} />
              {isBeside ? byCountry : null}
            </View>
            {isBeside ? null : (
              <FilterBar>
                {byCountry}
                {byBrawler}
              </FilterBar>
            )}
          </View>
        </Gutter>
      }
      renderSticky={loading || count > 0 ? (stuck) => <TableHead columns={columns} busy={busy && !loading} stuck={stuck} /> : undefined}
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

const styles = StyleSheet.create({
  head: { gap: space[12], paddingVertical: space[12] },
  controls: { gap: space[12] },
  tabs: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[8] },
});
