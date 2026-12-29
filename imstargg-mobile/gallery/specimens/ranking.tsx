import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View, type ListRenderItemInfo } from "react-native";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { FilterBar } from "~/ds/FilterBar";
import { useFontScale } from "~/ds/fontScale";
import { Select } from "~/ds/Select";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { rowHeight } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { Tabs } from "~/ds/Tabs";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { space } from "~/ds/tokens";
import { Gutter } from "~/features/screen/Gutter";
import { ScreenList } from "~/features/screen/ScreenList";
import { BRAWLERS } from ".";
import { RANKING_COLUMNS } from "./table";

type Player = { rank: number; name: string; club: string; trophies: number; imageUrl: string | null };

const icon = (id: number) => `https://cdn.imstargg.com/player/icon/${id}.png`;
/** 시안의 첫 다섯 줄. */
const TOP: readonly Omit<Player, "rank">[] = [
  { name: "Moonlight", club: "별빛 클럽", trophies: 98_412, imageUrl: icon(28000624) },
  { name: "제로투", club: "새벽 브롤", trophies: 97_880, imageUrl: icon(28001238) },
  { name: "KR 하늘", club: "서울 스타즈", trophies: 97_215, imageUrl: icon(28000982) },
  { name: "브롤러킹", club: "새벽 브롤", trophies: 96_904, imageUrl: icon(28000010) },
  { name: "Nova", club: "별빛 클럽", trophies: 95_770, imageUrl: icon(28000175) },
];
/** 나머지 줄에 돌려 쓰는 지어낸 이름. */
const NAMES = ["하루", "초코우유", "Pebble", "여름밤", "구름", "Marble 7", "솜사탕맛집"];
const PLAYERS: readonly Player[] = Array.from({ length: 200 }, (_, i) => ({
  rank: i + 1,
  ...(TOP[i] ?? { name: NAMES[i % NAMES.length]!, club: "초록 언덕", trophies: 95_770 - (i - 4) * 211, imageUrl: null }),
}));

const RANKING_TYPES = [
  { key: "player", label: "플레이어" },
  { key: "club", label: "클럽" },
  { key: "brawler", label: "브롤러별" },
] as const;
const COUNTRIES = ["글로벌", "한국", "중국", "일본", "독일", "미국"].map((label) => ({ value: label, label }));

/** 제목 · 탭 · 거르기. 셀렉트가 하나면 탭의 오른쪽에, 둘이면 탭 아래의 줄에 놓는다. */
function Head() {
  const [type, setType] = useState<(typeof RANKING_TYPES)[number]["key"]>("player");
  const [country, setCountry] = useState("글로벌");
  const [brawler, setBrawler] = useState("쉘리");
  const byCountry = <Select label="국가" value={country} options={COUNTRIES} onValueChange={setCountry} />;
  return (
    <Gutter style={styles.head}>
      <View style={styles.title}>
        <Text type="title-2" role="heading">트로피 랭킹</Text>
        <Text type="data" color="ink-2">트로피가 가장 많은 플레이어 200명이에요</Text>
      </View>
      <View style={styles.tabs}>
        <Tabs label="랭킹 종류" layout="start" items={RANKING_TYPES} current={type} onPress={setType} />
        {type === "brawler" ? null : <View style={styles.beside}>{byCountry}</View>}
      </View>
      {type === "brawler" ? (
        <FilterBar>
          {byCountry}
          <Select label="브롤러" value={brawler} options={BRAWLERS} onValueChange={setBrawler} />
        </FilterBar>
      ) : null}
    </Gutter>
  );
}

function PlayerRow({ rank, name, club, trophies, imageUrl }: Player) {
  const router = useRouter();
  return (
    <TableRow
      columns={RANKING_COLUMNS}
      label={`${rank}위, ${name}, ${club}, 트로피 ${formatNumber(trophies)}`}
      onPress={() => router.push("/screen/club")}
      last={rank === PLAYERS.length}
      cells={{
        rank: rank === 1 || rank === 2 || rank === 3 ? <TierBadge rank={rank} /> : <Text type="body-compact" color="ink-2">{String(rank)}</Text>,
        name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={imageUrl} />} name={name} sub={club} />,
        trophies: <NumberCell strong>{formatNumber(trophies)}</NumberCell>,
      }}
    />
  );
}
const keyOf = ({ rank }: Player) => String(rank);
const renderPlayer = ({ item }: ListRenderItemInfo<Player>) => <PlayerRow {...item} />;

/** 부품을 실제 화면처럼 모은 것. 줄을 누르면 클럽 견본이 열린다. */
export const Ranking = () => (
  <ScreenList
    menu="rankings"
    data={PLAYERS}
    keyExtractor={keyOf}
    renderItem={renderPlayer}
    rowHeight={rowHeight(useFontScale())}
    head={<Head />}
    renderSticky={(stuck) => <TableHead columns={RANKING_COLUMNS} stuck={stuck} />}
  />
);

const styles = StyleSheet.create({
  head: { paddingVertical: space[12], gap: space[12] },
  title: { gap: space[2] },
  tabs: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[8] },
  // 자리가 모자라면 탭이 아니라 셀렉트가 줄어든다
  beside: { flexShrink: 1 },
});
