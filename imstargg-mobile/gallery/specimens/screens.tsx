import type { ReactNode } from "react";
import { StyleSheet, View, type ListRenderItemInfo } from "react-native";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button } from "~/ds/Button";
import { useFontScale } from "~/ds/fontScale";
import { NameCell, NumberCell } from "~/ds/table/cells";
import { rowHeight } from "~/ds/table/columns";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { Tabs } from "~/ds/Tabs";
import { Text } from "~/ds/Text";
import { colors, space } from "~/ds/tokens";
import { Gutter } from "~/features/screen/Gutter";
import { ScreenList } from "~/features/screen/ScreenList";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { MEMBER_COLUMNS, RANKING_COLUMNS } from "./table";

const ignore = () => undefined;

const styles = StyleSheet.create({
  title: { paddingVertical: space[12] },
  // 목차 위의 머리와 아래의 절이 놓일 자리
  brawlerHead: { height: 248, backgroundColor: colors["header-bg"] },
  brawlerBody: { height: 1600 },
  contents: { backgroundColor: colors.canvas },
  footer: { height: 88, backgroundColor: colors.surface },
});

type Player = { place: number; name: string; trophies: number };
const players = (count: number): Player[] => Array.from({ length: count }, (_, i) => ({ place: i + 1, name: `플레이어 ${i + 1}`, trophies: 98_412 - i * 211 }));
const PLAYERS = players(200);
const MEMBERS = players(30);
const keyOf = ({ place }: Player) => String(place);

const Title = ({ children }: { children: string }) => (
  <Gutter style={styles.title}>
    <Text type="title-2" role="heading">{children}</Text>
  </Gutter>
);

const rankingRow = ({ item: { place, name, trophies }, index }: ListRenderItemInfo<Player>) => (
  <TableRow
    columns={RANKING_COLUMNS}
    label={`${place}위, ${name}, 별빛 클럽, 트로피 ${formatNumber(trophies)}`}
    onPress={ignore}
    last={index === PLAYERS.length - 1}
    cells={{
      rank: <Text type="body-compact" color="ink-2">{String(place)}</Text>,
      name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={null} />} name={name} sub="별빛 클럽" />,
      trophies: <NumberCell strong>{formatNumber(trophies)}</NumberCell>,
    }}
  />
);

const Ranking = () => (
  <ScreenList
    menu="rankings"
    data={PLAYERS}
    keyExtractor={keyOf}
    renderItem={rankingRow}
    rowHeight={rowHeight(useFontScale())}
    head={<Title>트로피 랭킹</Title>}
    renderSticky={(stuck) => <TableHead columns={RANKING_COLUMNS} stuck={stuck} />}
  />
);

const memberRow = ({ item: { name, trophies } }: ListRenderItemInfo<Player>) => (
  <TableRow
    columns={MEMBER_COLUMNS}
    label={`${name}, 부회장, 트로피 ${formatNumber(trophies)}`}
    onPress={ignore}
    cells={{
      name: <NameCell leading={<BrawlerAvatar decorative type="player" name={name} imageUrl={null} />} name={name} />,
      role: <Text type="body-compact" color="ink-2" lines={1}>부회장</Text>,
      trophies: <NumberCell>{formatNumber(trophies)}</NumberCell>,
    }}
  />
);

const Club = () => (
  <ScreenList
    menu="rankings"
    parent
    data={MEMBERS}
    keyExtractor={keyOf}
    renderItem={memberRow}
    rowHeight={rowHeight(useFontScale())}
    head={<Title>별빛 클럽</Title>}
    renderSticky={(stuck) => <TableHead columns={MEMBER_COLUMNS} sort={{ key: "trophies", order: "descending" }} onSort={ignore} stuck={stuck} />}
    foot={<Gutter><Button variant="text" onPress={ignore}>더 보기</Button></Gutter>}
  />
);

const CONTENTS = [
  { key: "overview", label: "개요" },
  { key: "matchups", label: "이기는 법" },
  { key: "maps", label: "이벤트" },
  { key: "build", label: "빌드" },
] as const;

const Brawler = () => (
  <ScreenScroll
    menu="brawlers"
    parent
    head={<View style={styles.brawlerHead} />}
    renderSticky={() => (
      <View style={styles.contents}>
        <Gutter><Tabs label="목차" items={CONTENTS} current="matchups" onPress={ignore} /></Gutter>
      </View>
    )}
  >
    <View style={styles.brawlerBody} />
  </ScreenScroll>
);

/** 여백 없이 화면 전체에 하나만 놓는 견본. 주소는 `/screen/<이름>`, testID 는 `screen/<이름>` 이다. */
export const SCREENS: Record<string, ReactNode> = {
  home: <ScreenScroll menu={null} variant="home" footer={<View testID="footer" style={styles.footer} />} />,
  search: <ScreenScroll menu={null} variant="search" />,
  ranking: <Ranking />,
  club: <Club />,
  brawler: <Brawler />,
};
