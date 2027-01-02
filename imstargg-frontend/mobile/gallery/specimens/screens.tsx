import type { ReactNode, Ref } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import type { Club } from "@/domains/club/model";
import { searchGroupEmptyText, searchGroupFailedText } from "@/features/search/groupText";
import type { RecentEntry } from "@/lib/recentEntry";
import { Card, FoldCard } from "~/ds/Card";
import { colors } from "~/ds/tokens";
import { FeedbackLink } from "~/features/feedback/FeedbackLink";
import { UpdateScreen } from "~/features/root/UpdateScreen";
import { Footer } from "~/features/screen/Footer";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenList } from "~/features/screen/ScreenList";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { ScreenSections } from "~/features/screen/ScreenSections";
import { AboutScreen } from "~/screens/about/AboutScreen";
import { ClubDetail } from "~/screens/club/ClubDetail";
import { recentGroup, waitingGroups, type PanelGroup, type PanelRow } from "~/screens/search/panelGroups";
import { SearchHead } from "~/screens/search/SearchHead";
import { SearchPanel } from "~/screens/search/SearchPanel";
import { CLUB, minutesAgo, viewOf } from "./heads";
import { Ranking } from "./ranking";
import { SearchResultScreen } from "./search";

const ignore = () => undefined;

const styles = StyleSheet.create({
  // 목차 위의 머리가 놓일 자리
  brawlerHead: { height: 248, backgroundColor: colors["header-bg"] },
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

/** `height` 에 카드 머리 48 과 아래 여백 16 을 더하면 시안에서 그 절의 높이다. */
const brawlerSection = (key: string, label: string, title: string, height: number) => ({
  key,
  label,
  body: (ref: Ref<HostInstance>) => <Card title={title} titleRef={ref}><View style={{ height }} /></Card>,
});
const Brawler = () => (
  <ScreenSections
    menu="brawlers"
    parent
    head={<View style={styles.brawlerHead} />}
    label="목차"
    first={{ key: "overview", label: "개요" }}
    sections={[
      brawlerSection("matchups", "이기는 법", "이기는 법", 768),
      brawlerSection("maps", "이벤트", "잘 맞는 이벤트", 172),
      brawlerSection("build", "빌드", "빌드", 792),
    ]}
  >
    <FoldCard title="랭킹 TOP 5">{null}</FoldCard>
  </ScreenSections>
);

const CDN = "https://cdn.imstargg.com";
const RECENTS: readonly RecentEntry[] = [
  { type: "player", key: "#88J8Q9RPV", name: "HelloWorld", imageUrl: `${CDN}/player/icon/28000000.png`, sub: "#88J8Q9RPV", addedAt: 4 },
  { type: "event", key: "15000053", name: "뜨거운 감자", imageUrl: `${CDN}/event/mode/icon/2.webp`, sub: "하이스트", addedAt: 3 },
  { type: "brawler", key: "16000001", name: "콜트", imageUrl: `${CDN}/brawler/portrait/16000001.webp`, sub: "대미지 딜러", addedAt: 2 },
  { type: "club", key: "#2PQ9L8YV", name: "브롤 연구소", imageUrl: `${CDN}/club/badge/8000021.png`, sub: "#2PQ9L8YV", addedAt: 1 },
];

const found = { href: "", highlight: { name: "콜트", sub: "" }, recent: null };
type Found = readonly [name: string, sub: string, image: number, trophies: string];
const foundRows = (type: "player" | "club", folder: string, rows: readonly Found[]): PanelRow[] =>
  rows.map(([name, sub, image, text]) => ({
    ...found,
    key: sub,
    type,
    name,
    sub,
    imageUrl: `${CDN}/${folder}/${image}.png`,
    end: { type: "trophies", text },
    label: `${name}, ${sub.replace(" · ", ", ")}, 트로피 ${text}`,
  }));
/** 이름을 친 미리보기. 플레이어는 더 있어 수를 적지 않고, 이벤트는 0건이다. */
const PREVIEW: readonly PanelGroup[] = [
  {
    key: "players",
    title: "플레이어",
    empty: "",
    rows: foundRows("player", "player/icon", [
      ["콜트", "#Y2R8QPL9C", 28000175, "27,360"],
      ["콜트장인", "#VP2GQ0LYC · 마스터 II", 28000020, "42,096"],
      ["콜트러버", "#2Q8YLJ0RP · 전설 III", 28000624, "38,410"],
      ["콜트원툴", "#P8Q2LJC9Y · 신화 III", 28000210, "31,870"],
      ["총은 콜트", "#20RYQG8UL", 28000402, "24,515"],
    ]),
  },
  {
    key: "clubs",
    title: "클럽",
    count: "3개",
    empty: "",
    rows: foundRows("club", "club/badge", [
      ["콜트 연구회", "#2PQ9L8YV · 멤버 27/30", 8000029, "812,440"],
      ["콜트 사랑", "#8LQY2P0RG · 멤버 19/30", 8000023, "402,115"],
      ["우리는 콜트", "#Q0YL8P2GC · 멤버 8/30", 8000018, "96,300"],
    ]),
  },
  {
    key: "brawlers",
    title: "브롤러",
    count: "1개",
    empty: "",
    rows: [
      {
        ...found,
        key: "16000001",
        type: "brawler",
        name: "콜트",
        sub: "대미지 딜러",
        imageUrl: `${CDN}/brawler/portrait/16000001.webp`,
        rarity: "rare",
        end: { type: "tier", tier: "S", winRate: "55.8%" },
        label: "콜트, 대미지 딜러, 티어 S, 승률 55.8%",
      },
    ],
  },
  { key: "events", title: "이벤트", count: "0개", empty: searchGroupEmptyText("events", "콜트"), rows: [] },
];
/** 아직 모으지 않은 태그를 친 미리보기. 플레이어는 받지 못했다. */
const TAG_PREVIEW: readonly PanelGroup[] = [
  { key: "players", title: "플레이어", empty: searchGroupFailedText("players"), rows: [] },
  {
    key: "clubs",
    title: "클럽",
    empty: "",
    rows: [{ key: "load", type: "club", href: "", name: "#2PQ9L8YV", sub: null, imageUrl: null, end: { type: "load" }, label: "#2PQ9L8YV 클럽 불러오기", recent: null }],
  },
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
  home: <ScreenScroll menu={null} variant="home" footer={<Footer feedback={<FeedbackLink />} />} />,
  about: <AboutScreen />,
  search: <Recents recents={RECENTS} />,
  "search-empty": <Recents recents={[]} />,
  "search-preview": <Search value="콜트" panel={<SearchPanel groups={PREVIEW} onPick={ignore} />} />,
  "search-preview-tag": <Search value="#2PQ9L8YV" panel={<SearchPanel groups={TAG_PREVIEW} onPick={ignore} />} />,
  "search-waiting": <Search value="콜트" panel={<SearchPanel waiting groups={waitingGroups("콜트")} onPick={ignore} />} />,
  "search-result": <SearchResultScreen />,
  ranking: <Ranking />,
  club: <ClubScreen club={CLUB} />,
  "club-waiting": <ClubScreen />,
  "club-empty": <ClubScreen club={{ ...CLUB, trophies: 0, members: [] }} />,
  brawler: <Brawler />,
  failure: <ScreenFailure retrying={false} onRetry={ignore} />,
  update: <UpdateScreen />,
};
