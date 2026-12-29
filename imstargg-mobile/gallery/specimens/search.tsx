import type { ReactNode } from "react";
import { View, type ListRenderItemInfo } from "react-native";
import type { Club, ClubMember } from "@/domains/club/model";
import type { RankedRank } from "@/domains/enums/rankedRank";
import type { Player } from "@/domains/player/model";
import type { GroupState, SearchView } from "@/features/search/runSearch";
import { ScreenList } from "~/features/screen/ScreenList";
import { ResultLine } from "~/screens/search/ResultLine";
import { resultLines, type SearchLine } from "~/screens/search/resultLines";
import { SearchHead } from "~/screens/search/SearchHead";
import type { MoreState } from "~/screens/search/useFoundPages";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

const NO_RANK = { rank: null, elo: 0 };
const playerOf = (name: string, tag: string, icon: number, trophies: number, club: string, rank: RankedRank | null): Player => ({
  tag,
  name,
  nameColor: null,
  iconId: icon,
  iconImageUrl: `${CDN}/player/icon/${icon}.png`,
  trophies,
  highestTrophies: trophies,
  expLevel: 0,
  expPoints: 0,
  victories3vs3: 0,
  victoriesSolo: 0,
  victoriesDuo: 0,
  totalPrestigeLevel: 0,
  ranked: { seasonId: 0, current: { rank, elo: 0 }, highestSeason: NO_RANK, highestAllTime: NO_RANK },
  fame: null,
  club: { tag: "#2PQ9L8YV", name: club },
});
const MEMBER: ClubMember = { tag: "", name: "", nameColor: null, role: "MEMBER", trophies: 0, iconId: 0, iconImageUrl: null };
const clubOf = (name: string, tag: string, badge: number, trophies: number, members: number): Club => ({
  tag,
  name,
  description: "",
  type: "OPEN",
  badgeId: badge,
  badgeImageUrl: `${CDN}/club/badge/${badge}.png`,
  requiredTrophies: 0,
  trophies,
  members: Array(members).fill(MEMBER),
});
const COLT_CLUB = clubOf("콜트 연구회", "#2PQ9L8YV", 8000029, 812_440, 27);

const PLAYERS = [
  playerOf("콜트", "#Y2R8QPL9C", 28000175, 27_360, "콜트 연구회", null),
  playerOf("콜트장인", "#VP2GQ0LYC", 28000020, 42_096, "브롤 연구소", "MASTERS_2"),
  playerOf("콜트러버", "#2Q8YLJ0RP", 28000624, 38_410, "새벽 원정대", "LEGENDARY_3"),
];
const CLUBS = [COLT_CLUB, clubOf("콜트 사랑", "#8LQY2P0RG", 8000023, 402_115, 19), clubOf("우리는 콜트", "#Q0YL8P2GC", 8000018, 96_300, 8)];

const ok = <T,>(...items: T[]): GroupState<T> => ({ status: "ok", items, hasMore: false });
/** 시안의 결과. */
const FOUND: SearchView = {
  query: "콜트",
  mode: "name",
  tag: null,
  brawlers: ok({
    brawler: { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: `${CDN}/brawler/portrait/16000001.webp`, pinImageUrl: null },
    tier: "S",
    winRate: 0.558,
  }),
  events: ok(),
  players: ok(...PLAYERS),
  clubs: ok(...CLUBS),
  loadable: { player: false, club: false },
  empty: false,
};
/** 시안에 없는 일곱 자리 트로피. */
const SEVEN_DIGITS: SearchView = { ...FOUND, clubs: ok({ ...COLT_CLUB, trophies: 2_345_678 }) };
/** 시안에 없는 이벤트 묶음과 실패. */
const OTHERS: SearchView = {
  ...FOUND,
  events: ok({ id: 15000053, mapName: "콜트 금고", mapImageUrl: null, mode: { id: 2, name: "하이스트", iconImageUrl: `${CDN}/event/mode/icon/2.webp`, colorKey: "heist", resultType: "RESULT" } }),
  clubs: { status: "error" },
};
const HIDDEN = { status: "hidden" } as const;
/** 시안의 태그 검색. 플레이어는 아직 모으지 않았다. */
const BY_TAG: SearchView = {
  ...FOUND,
  query: "#2PQ9L8YV",
  mode: "tag",
  tag: "#2PQ9L8YV",
  brawlers: HIDDEN,
  events: HIDDEN,
  players: ok(),
  clubs: ok(COLT_CLUB),
  loadable: { player: true, club: false },
};

/** 플레이어에 다음 쪽이 있는 결과의 줄. */
const linesWithMore = (more: MoreState) => resultLines(FOUND, { players: { items: PLAYERS, more }, clubs: { items: CLUBS, more: null } });

/** 결과의 한 줄. 내용의 폭을 다 쓴다. */
const Line = ({ view, at, lines = resultLines(view) }: { view: SearchView; at: string; lines?: SearchLine[] }) => (
  <View style={{ width: "100%" }}>
    <ResultLine line={lines.find(({ key }) => key === at)!} view={view} retrying={false} onRetry={ignore} onPick={ignore} />
  </View>
);

/** 검색 결과의 줄마다. */
export const SEARCH_RESULT: Record<string, ReactNode> = {
  brawler: <Line view={FOUND} at="brawler:16000001" />,
  event: <Line view={OTHERS} at="event:15000053" />,
  player: <Line view={FOUND} at="player:#Y2R8QPL9C" />,
  "player-rank": <Line view={FOUND} at="player:#VP2GQ0LYC" />,
  club: <Line view={FOUND} at="club:#2PQ9L8YV" />,
  "club-seven-digits": <Line view={SEVEN_DIGITS} at="club:#2PQ9L8YV" />,
  "club-tag": <Line view={BY_TAG} at="club:#2PQ9L8YV" />,
  load: <Line view={BY_TAG} at="load:player" />,
  error: <Line view={OTHERS} at="error:clubs" />,
  more: <Line view={FOUND} at="more:players" lines={linesWithMore("ready")} />,
  "more-failed": <Line view={FOUND} at="more:players" lines={linesWithMore("failed")} />,
};

const RESULT_LINES = linesWithMore("ready");
const keyOf = ({ key }: SearchLine) => key;
const resultLine = ({ item }: ListRenderItemInfo<SearchLine>) => <ResultLine line={item} view={FOUND} retrying={false} onRetry={ignore} onPick={ignore} />;

/** 결과를 보는 검색 화면. */
export const SearchResultScreen = () => (
  <ScreenList
    menu={null}
    variant="search"
    head={<SearchHead value="콜트" onValueChange={ignore} onSubmit={ignore} autoFocus={false} panel={null} guide />}
    data={RESULT_LINES}
    keyExtractor={keyOf}
    renderItem={resultLine}
  />
);
