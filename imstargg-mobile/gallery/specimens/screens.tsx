import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Club } from "@/domains/club/model";
import { searchGroupEmptyText, searchGroupFailedText } from "@/features/search/groupText";
import type { RecentEntry } from "@/lib/recentEntry";
import { Gutter } from "~/ds/Gutter";
import { Tabs } from "~/ds/Tabs";
import { colors } from "~/ds/tokens";
import { Footer } from "~/features/screen/Footer";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenList } from "~/features/screen/ScreenList";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { ClubDetail } from "~/screens/club/ClubDetail";
import { recentGroup, waitingGroups, type PanelGroup } from "~/screens/search/panelGroups";
import { SearchHead } from "~/screens/search/SearchHead";
import { SearchPanel } from "~/screens/search/SearchPanel";
import { CLUB, minutesAgo, viewOf } from "./heads";
import { Ranking } from "./ranking";
import { SearchResultScreen } from "./search";

const ignore = () => undefined;

const styles = StyleSheet.create({
  // 목차 위의 머리와 아래의 절이 놓일 자리
  brawlerHead: { height: 248, backgroundColor: colors["header-bg"] },
  brawlerBody: { height: 1600 },
  contents: { backgroundColor: colors.canvas },
});

const ClubScreen = ({ club }: { club?: Club }) => (
  <ClubDetail
    tag={CLUB.tag}
    club={club}
    renewal={club ? viewOf("ready", minutesAgo(10)) : viewOf("waiting", null)}
    onRefresh={async () => undefined}
    onPressMember={ignore}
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

const CDN = "https://cdn.imstargg.com";
const RECENTS: readonly RecentEntry[] = [
  { type: "player", key: "#88J8Q9RPV", name: "HelloWorld", imageUrl: `${CDN}/player/icon/28000000.png`, sub: "#88J8Q9RPV", addedAt: 4 },
  { type: "event", key: "15000053", name: "뜨거운 감자", imageUrl: `${CDN}/event/mode/icon/2.webp`, sub: "하이스트", addedAt: 3 },
  { type: "brawler", key: "16000001", name: "콜트", imageUrl: `${CDN}/brawler/portrait/16000001.webp`, sub: "대미지 딜러", addedAt: 2 },
  { type: "club", key: "#2PQ9L8YV", name: "브롤 연구소", imageUrl: `${CDN}/club/badge/8000021.png`, sub: "#2PQ9L8YV", addedAt: 1 },
];

const highlight = { name: "콜트", sub: "" };
/** 줄 · 불러오기 · 0건 · 실패. 한 번의 검색에서는 함께 나오지 않는다. */
const PREVIEW: readonly PanelGroup[] = [
  {
    key: "players",
    title: "플레이어",
    count: "2명",
    empty: "",
    rows: [
      { key: "1", type: "player", href: "", name: "콜트", sub: "#Y2R8QPL9C", imageUrl: `${CDN}/player/icon/28000175.png`, highlight, end: { type: "trophies", text: "27,360" }, label: "콜트, #Y2R8QPL9C, 콜트 연구회, 트로피 27,360", recent: null },
      { key: "2", type: "player", href: "", name: "콜트장인", sub: "#VP2GQ0LYC · 마스터 II", imageUrl: `${CDN}/player/icon/28000020.png`, highlight, end: { type: "trophies", text: "42,096" }, label: "콜트장인, #VP2GQ0LYC, 마스터 II, 브롤 연구소, 트로피 42,096", recent: null },
    ],
  },
  {
    key: "clubs",
    title: "클럽",
    empty: "",
    rows: [{ key: "load", type: "club", href: "", name: "#2PQ9L8YV", sub: null, imageUrl: null, end: { type: "load" }, label: "#2PQ9L8YV 클럽 불러오기", recent: null }],
  },
  { key: "brawlers", title: "브롤러", count: "0개", empty: searchGroupEmptyText("brawlers", "콜트"), rows: [] },
  { key: "events", title: "이벤트", empty: searchGroupFailedText("events"), rows: [] },
];

/** 칸 아래에 목록을 편 검색 화면. */
const Search = ({ value = "", panel }: { value?: string; panel: ReactNode }) => (
  <ScreenList
    menu={null}
    variant="search"
    head={<SearchHead value={value} onValueChange={ignore} onSubmit={ignore} autoFocus={false} panel={panel} guide={false} />}
    data={[]}
    keyExtractor={String}
    renderItem={() => null}
  />
);
const Recents = ({ recents }: { recents: readonly RecentEntry[] }) => (
  <Search panel={<SearchPanel groups={[recentGroup(recents)]} onPick={ignore} onDelete={ignore} onClear={ignore} />} />
);

/** 여백 없이 화면 전체에 하나만 놓는 견본. 주소는 `/screen/<이름>`, testID 는 `screen/<이름>` 이다. */
export const SCREENS: Record<string, ReactNode> = {
  home: <ScreenScroll menu={null} variant="home" footer={<Footer />} />,
  search: <Recents recents={RECENTS} />,
  "search-empty": <Recents recents={[]} />,
  "search-preview": <Search value="콜트" panel={<SearchPanel groups={PREVIEW} onPick={ignore} />} />,
  "search-waiting": <Search value="콜트" panel={<SearchPanel waiting groups={waitingGroups("콜트")} onPick={ignore} />} />,
  "search-result": <SearchResultScreen />,
  ranking: <Ranking />,
  club: <ClubScreen club={CLUB} />,
  "club-waiting": <ClubScreen />,
  "club-empty": <ClubScreen club={{ ...CLUB, trophies: 0, members: [] }} />,
  brawler: <Brawler />,
  failure: <ScreenFailure retrying={false} onRetry={ignore} />,
};
