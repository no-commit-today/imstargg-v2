import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { EventModeKey } from "@/domains/event/modeKey";
import type { Country } from "@/domains/ranking/country";
import type { BrawlerRanking } from "@/domains/ranking/model";
import type { BrawlerDisplayItem, BuildSection } from "@/domains/statistics/itemOwnership";
import { DEFAULT_TROPHY_RANGE, isRankedRange, type StatsTierRange } from "@/domains/statistics/ranges";
import type { EventRow } from "@/features/best-events/bestEvents";
import { FoldCard } from "~/ds/Card";
import { BuildPanel, BuildRows } from "~/screens/brawler/BuildCard";
import { EventRows, EventsPanel, WaitingEvents } from "~/screens/brawler/EventsCard";
import { TopPanel, TopRows } from "~/screens/brawler/RankingCard";
import { brawlerOf, NO_ITEMS } from "./brawlerInfo";
import { minutesAgo } from "./heads";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

/** 남은 시간은 시간 단위로 적는다. 그리는 동안 한 시간이 줄지 않게 1분을 더 둔다. */
const eventOf = (id: number, mapName: string, mode: readonly [name: string, colorKey: EventModeKey | null, icon: string], hoursLeft: number | null, winRate: number, diff: number): EventRow => ({
  event: { id, mapName, mapImageUrl: null, mode: { id, name: mode[0], colorKey: mode[1], iconImageUrl: `${CDN}/event/mode/icon/${mode[2]}`, resultType: "RESULT" } },
  endTime: hoursLeft === null ? null : minutesAgo(-hoursLeft * 60 - 1),
  winRate,
  diff,
  battleCount: 49_411,
});
const BRAWL_BALL = ["브롤볼", "brawl-ball", "5.webp"] as const;
const KNOCKOUT = ["녹아웃", "knockout", "20.webp"] as const;
const IN_ROTATION = [
  eventOf(15001222, "캐빈 피버", ["브롤 하키", "brawl-hockey", "45.png"], 10, 0.497, 3.5),
  eventOf(15001330, "인기 급증", BRAWL_BALL, 8, 0.474, 1.2),
  eventOf(15000548, "오픈 필드", KNOCKOUT, 2, 0.467, 0.5),
];
/** 이름이 긴 모드와 색을 정하지 않은 모드. 시안에는 없다. */
const MORE = [...IN_ROTATION, eventOf(15000920, "대형 전투 분지", ["5대5 클린 아웃", null, "22.webp"], 21, 0.466, 0.4), eventOf(15000118, "핀볼 드림", BRAWL_BALL, 21, 0.463, 0.1)];
const RANKED = [eventOf(15000022, "은신처", ["바운티", "bounty", "3.webp"], null, 0.484, 2.2), eventOf(15000548, "오픈 필드", KNOCKOUT, null, 0.467, 0.5)];

const Events = ({ rows, tierRange = "TROPHY_1000_PLUS" }: { rows: readonly EventRow[]; tierRange?: StatsTierRange }) => (
  <Wide>
    <EventsPanel ranked={isRankedRange(tierRange)}>
      <EventRows rows={rows} filter={{ tierRange, patchDate: "2026-11-11" }} patches={[]} busy={false} onPress={ignore} />
    </EventsPanel>
  </Wide>
);

const BEST_EVENTS: Record<string, ReactNode> = {
  trophy: <Events rows={IN_ROTATION} />,
  ranked: <Events rows={RANKED} tierRange="RANKED_MASTERS_PLUS" />,
  more: <Events rows={MORE} />,
  waiting: <Wide busy><EventsPanel ranked={false}><WaitingEvents /></EventsPanel></Wide>,
};

const itemOf = (type: BrawlerDisplayItem["type"], name: string, image: string, rate: number): BrawlerDisplayItem => ({
  key: image,
  type,
  name,
  imageUrl: `${CDN}/${image}.webp`,
  ownership: { rate, ownerCount: 0, totalCount: 0 },
});
/** 시안의 값. 접은 기어 셋은 지어냈다. */
const COLT_SECTIONS: readonly BuildSection[] = [
  { key: "gadgets", title: "가젯", items: [itemOf("gadget", "쾌속 장전기", "gadget/23000273", 1), itemOf("gadget", "실버 불렛", "gadget/23000319", 0.978)] },
  { key: "starPowers", title: "스타파워", items: [itemOf("starPower", "스피드 부츠", "starpower/23000077", 0.978), itemOf("starPower", "매그넘 스페셜", "starpower/23000138", 0.978)] },
  { key: "hyperCharge", title: "하이퍼차지", items: [itemOf("hyperCharge", "쌍권총", "hypercharge/23000614", 0.978)] },
  {
    key: "gears",
    title: "기어",
    items: [
      itemOf("gear", "피해", "gear/62000002", 0.848),
      itemOf("gear", "보호막", "gear/62000004", 0.783),
      itemOf("gear", "가젯 재사용 대기 시간", "gear/62000017", 0.304),
      itemOf("gear", "속도", "gear/62000000", 0.217),
      itemOf("gear", "시야", "gear/62000003", 0.152),
      itemOf("gear", "회복", "gear/62000001", 0.109),
    ],
  },
  {
    key: "buffies",
    title: "버피",
    items: [
      itemOf("buffy", "가젯", "brawler/buffy_gadget/16000001", 0.891),
      itemOf("buffy", "스타파워", "brawler/buffy_starpower/16000001", 0.87),
      itemOf("buffy", "하이퍼차지", "brawler/buffy_hypercharge/16000001", 0.935),
    ],
  },
];

function Build({ children }: { children: (gearsOpen: boolean, onGearsOpenChange: (open: boolean) => void) => ReactNode }) {
  const [trophy, setTrophy] = useState(DEFAULT_TROPHY_RANGE);
  const [gearsOpen, setGearsOpen] = useState(false);
  return <BuildPanel trophy={trophy} onTrophyChange={setTrophy}>{children(gearsOpen, setGearsOpen)}</BuildPanel>;
}

const COLT_BUILD = { brawler: brawlerOf(16000001, "콜트", "DAMAGE_DEALER"), infoItems: NO_ITEMS };
const BUILD: Record<string, ReactNode> = {
  colt: (
    <Wide>
      <Build>
        {(gearsOpen, onGearsOpenChange) => (
          <BuildRows {...COLT_BUILD} sections={COLT_SECTIONS} gearsOpen={gearsOpen} onGearsOpenChange={onGearsOpenChange} />
        )}
      </Build>
    </Wide>
  ),
  waiting: <Wide busy><Build>{(gearsOpen) => <BuildRows {...COLT_BUILD} sections={undefined} waiting={{ now: false }} gearsOpen={gearsOpen} onGearsOpenChange={ignore} />}</Build></Wide>,
};

const rankingOf = (rank: number, rankChange: number, name: string, clubName: string, trophies: number, icon: number | null): BrawlerRanking => ({
  country: "global",
  brawlerId: 16000001,
  rank,
  player: { tag: `#TEST${rank}`, name, nameColor: null, iconId: icon ?? 0, iconImageUrl: icon === null ? null : `${CDN}/player/icon/${icon}.png`, clubName },
  trophies,
  rankChange,
});
const TOP_FIVE = [
  rankingOf(1, 0, "브롤러킹", "새벽 브롤", 2_214, 28000010),
  rankingOf(2, 1, "콜트장인", "브롤 연구소", 2_198, 28000020),
  rankingOf(3, -1, "별빛사수", "새벽 원정대", 2_176, 28000030),
  rankingOf(4, 3, "한방총잡이", "", 2_163, null),
  rankingOf(5, 0, "무지개탄", "골든 리그", 2_150, 28000040),
];

function TopFive() {
  const [country, setCountry] = useState<Country>("global");
  return (
    <FoldCard title="콜트 랭킹 TOP 5">
      <TopPanel country={country} onCountryChange={setCountry} onPressAll={ignore}>
        <TopRows rows={TOP_FIVE} busy={false} onPress={ignore} />
      </TopPanel>
    </FoldCard>
  );
}

/** 상세의 절 가운데 잘 맞는 이벤트와 빌드, 목차에 없는 랭킹. */
export const BRAWLER_SECTIONS: Record<string, Record<string, ReactNode>> = {
  "best-events": BEST_EVENTS,
  build: BUILD,
  "top-ranking": { open: <Wide><TopFive /></Wide> },
};
