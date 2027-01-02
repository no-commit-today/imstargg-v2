import type { ReactNode } from "react";
import { View } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import type { RotationEvent } from "@/domains/event/model";
import type { EventModeKey } from "@/domains/event/modeKey";
import type { TopBrawler } from "@/domains/statistics/brawlerRows";
import { routes } from "@/lib/routes";
import { space } from "~/ds/tokens";
import { HomeHero } from "~/screens/home/HomeHero";
import { HomeSection } from "~/screens/home/HomeSection";
import { RotationRail, RotationRailSkeleton } from "~/screens/home/RotationRail";
import { TopBrawlers, TopBrawlersSkeleton } from "~/screens/home/TopBrawlers";

const CDN = "https://cdn.imstargg.com";

/** 묶음은 좌우 여백 안의 폭을 다 쓴다. */
const Wide = ({ children }: { children: ReactNode }) => <View style={{ width: "100%" }}>{children}</View>;
/** 머리는 화면 끝까지 닿는다. */
const Bleed = ({ children }: { children: ReactNode }) => <View style={{ alignSelf: "stretch", marginHorizontal: -space[16] }}>{children}</View>;
/** 줄이 여백 밖으로 나가는 만큼을 비워, 틀의 크기가 줄과 같다. */
const RailRoom = ({ children }: { children: ReactNode }) => (
  <Bleed><View style={{ paddingHorizontal: space[16], paddingVertical: space[4] }}>{children}</View></Bleed>
);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const OPENED_AT = Date.now();

type Mode = readonly [name: string, icon: string, colorKey: EventModeKey | null];
/** 보는 동안 남은 시간이 바뀌지 않게 50초를 더 둔다. */
const rotationOf = (id: number, mapName: string, left: number, mode: Mode | null): RotationEvent => ({
  event: {
    id,
    mapName,
    mapImageUrl: null,
    mode: mode && { id: parseInt(mode[1]), name: mode[0], iconImageUrl: `${CDN}/event/mode/icon/${mode[1]}`, colorKey: mode[2], resultType: "RESULT" },
  },
  startTime: new Date(OPENED_AT - HOUR).toISOString(),
  endTime: new Date(OPENED_AT + left + 50_000).toISOString(),
});
const GEM_GRAB: Mode = ["젬그랩", "0.webp", "gem-grab"];
const BRAWL_BALL: Mode = ["브롤볼", "5.webp", "brawl-ball"];
const ROTATION: readonly RotationEvent[] = [
  rotationOf(15000007, "암석 광산", 48 * MINUTE, GEM_GRAB),
  rotationOf(15001102, "수천 걸음의 여정", 48 * MINUTE, ["5대5 녹아웃", "35.webp", "knockout"]),
  rotationOf(15000387, "역전", 4 * HOUR, ["바스켓 브롤", "22.webp", null]),
  rotationOf(15001330, "인기 급증", 8 * HOUR, BRAWL_BALL),
  rotationOf(15001222, "캐빈 피버", 10 * HOUR, ["브롤 하키", "45.png", "brawl-hockey"]),
  rotationOf(15000920, "대형 전투 분지", 12 * HOUR, ["5대5 클린 아웃", "31.webp", "clean-out"]),
  rotationOf(15000082, "레이어 케이크", 16 * HOUR, ["바운티", "3.webp", "bounty"]),
  rotationOf(15001383, "침몰한 항구", 18 * HOUR, ["핫존", "17.webp", "hot-zone"]),
  rotationOf(15000959, "플라잉 판타지", 20 * HOUR, ["솔로 쇼다운", "6.webp", "showdown"]),
];
const FEW = [
  rotationOf(15000007, "암석 광산", -MINUTE, GEM_GRAB),
  rotationOf(15000387, "역전", 4 * HOUR, null),
  rotationOf(15001330, "인기 급증", 8 * HOUR, BRAWL_BALL),
];
const LONG = [rotationOf(1, "끝없이 펼쳐진 모래 언덕", 48 * MINUTE, GEM_GRAB), ...ROTATION.slice(1, 5)];

const topOf = (id: number, name: string, rarity: Brawler["rarity"], winRate: number): TopBrawler => ({
  brawler: { id, name, rarity, role: "DAMAGE_DEALER", portraitImageUrl: `${CDN}/brawler/portrait/${id}.webp`, pinImageUrl: null },
  tier: "S",
  winRate,
});
const TOPS = [topOf(16000001, "콜트", "RARE", 0.558), topOf(16000016, "팸", "EPIC", 0.554), topOf(16000020, "프랭크", "EPIC", 0.551)];

/** 홈의 조각. 한 줄은 다섯부터이고, 그 아래는 두 칸씩이다. */
export const HOME: Record<string, ReactNode> = {
  hero: <Bleed><HomeHero /></Bleed>,
  section: <Wide><HomeSection title="지금 진행 중" more="이벤트 전체" href={routes.events()}>{null}</HomeSection></Wide>,
  rotation: <RailRoom><RotationRail rotation={ROTATION} /></RailRoom>,
  "rotation-few": <Wide><RotationRail rotation={FEW} /></Wide>,
  "rotation-long": <RailRoom><RotationRail rotation={LONG} /></RailRoom>,
  "rotation-loading": <RailRoom><RotationRailSkeleton /></RailRoom>,
  top: <Wide><TopBrawlers tops={TOPS} /></Wide>,
  "top-few": <Wide><TopBrawlers tops={TOPS.slice(0, 2)} /></Wide>,
  "top-loading": <Wide><TopBrawlersSkeleton /></Wide>,
};
