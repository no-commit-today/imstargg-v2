import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import type { BattleEvent } from "@/domains/event/model";
import type { ResultStatsRow } from "@/domains/statistics/resultRows";
import { MapHero, type HeroStats } from "~/screens/event/MapHero";
import { ResultRow } from "~/screens/event/ResultRow";
import type { ShownEvent } from "~/screens/event/useEvent";
import { brawlerOf } from "./brawlerInfo";
import { Fitting } from "./brawlers";
import { minutesAgo } from "./heads";

const CDN = "https://cdn.imstargg.com/event";
const ignore = () => undefined;

type Mode = NonNullable<BattleEvent["mode"]>;
const modeOf = (id: number, name: string, resultType: Mode["resultType"], colorKey: Mode["colorKey"]): Mode => ({ id, name, iconImageUrl: `${CDN}/mode/icon/${id}.webp`, resultType, colorKey });
const eventOf = (id: number, mapName: string, mode: Mode): BattleEvent => ({ id, mapName, mapImageUrl: `${CDN}/map/${id}.webp`, mode });
/** 그리는 동안 한 시간이 줄지 않게 30분을 더 둔다. */
const hoursLater = (hours: number) => minutesAgo(-60 * hours - 30);

const rowOf = (brawler: Brawler, diff: number): ResultStatsRow => ({
  brawler,
  tier: "S",
  tierScore: 90,
  winRate: 0.6,
  pickRate: 0.05,
  battleCount: 15_349,
  overallWinRate: 0.6 - diff / 100,
  diff,
  banRate: null,
});
const AMBER: Brawler = { ...brawlerOf(16000040, "앰버", "CONTROLLER"), rarity: "LEGENDARY" };
const VINCE: Brawler = { ...brawlerOf(16000110, "빈스", "DAMAGE_DEALER"), rarity: "MYTHIC" };
const FROG: Brawler = { ...brawlerOf(16000111, "선더 프로그", "ARTILLERY"), rarity: "LEGENDARY" };
const DYNAMIKE: Brawler = { ...brawlerOf(16000009, "다이너마이크", "ARTILLERY"), rarity: "SUPER_RARE" };

const SURGE: ShownEvent = { event: eventOf(15001330, "인기 급증", modeOf(5, "브롤볼", "RESULT", "brawl-ball")), endTime: hoursLater(8), ranked: true };
const FANTASY: ShownEvent = { event: eventOf(15000959, "플라잉 판타지", modeOf(6, "솔로 쇼다운", "RANK", "showdown")), endTime: hoursLater(20), ranked: false };
const BASIN: ShownEvent = { event: eventOf(15000920, "대형 전투 분지", modeOf(31, "5대5 클린 아웃", null, "clean-out")), endTime: hoursLater(12), ranked: false };
const COMEBACK: ShownEvent = { event: eventOf(15000387, "역전", modeOf(22, "바스켓 브롤", "RESULT", null)), endTime: hoursLater(4), ranked: true };
const STATS: HeroStats = { battles: 290_962, lastBattleAt: minutesAgo(130), best: [rowOf(AMBER, 5.7), rowOf(VINCE, 4.4), rowOf(FROG, 4)] };

type Props = { shown: ShownEvent | undefined; stats: HeroStats | "waiting" | null; tracked?: boolean; withBest?: boolean };
const Hero = ({ tracked = true, withBest = true, ...rest }: Props) => (
  <View style={{ width: "100%" }}><MapHero {...rest} tracked={tracked} withBest={withBest} onPressBrawler={ignore} /></View>
);

export const MAP_HERO: Record<string, ReactNode> = {
  result: <Hero shown={SURGE} stats={STATS} />,
  rank: <Hero shown={FANTASY} stats={{ battles: null, lastBattleAt: minutesAgo(130), best: [] }} withBest={false} />,
  unsupported: <Hero shown={BASIN} stats={null} tracked={false} withBest={false} />,
  empty: <Hero shown={SURGE} stats={null} />,
  // 색 없는 모드에 가장 긴 값: 이레가 지나 날짜로 적는 시각, 두 자리 차이, 여섯 글자 이름
  "both-tags": <Hero shown={COMEBACK} stats={{ battles: 1_290_962, lastBattleAt: "2026-11-10T14:59:59Z", best: [rowOf(DYNAMIKE, 12.4), rowOf(FROG, 11.1), rowOf(AMBER, 10)] }} />,
  "no-image": <Hero shown={{ ...SURGE, event: { ...SURGE.event, mapImageUrl: null } }} stats={{ ...STATS, best: STATS.best.slice(0, 2) }} />,
  waiting: <Hero shown={SURGE} stats="waiting" />,
  "rank-waiting": <Hero shown={FANTASY} stats="waiting" withBest={false} />,
  unknown: <Hero shown={undefined} stats="waiting" tracked={false} withBest={false} />,
};

/** 누르면 펼쳐지는 줄. */
function Row({ showBan, showPickRate }: { showBan: boolean; showPickRate: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <ResultRow
      row={{ ...rowOf(FROG, 4), winRate: 0.716, overallWinRate: 0.676, pickRate: 0.053, banRate: 0.62 }}
      showBan={showBan}
      showPickRate={showPickRate}
      waiting={false}
      last
      open={open}
      onToggle={() => setOpen(!open)}
      onPress={ignore}
    />
  );
}

export const EVENT_TABLES = {
  "event-open": <Fitting>{(fits) => <Row showBan={false} showPickRate={fits} />}</Fitting>,
  "event-ranked-open": <Fitting>{(fits) => <Row showBan showPickRate={fits} />}</Fitting>,
  "event-narrow": <View style={{ width: "100%" }}><Row showBan showPickRate={false} /></View>,
} satisfies Record<string, ReactNode>;
