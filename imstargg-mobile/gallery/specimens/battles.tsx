import type { ReactNode } from "react";
import { View } from "react-native";
import type { ModeBattleSummary, RecentBattleSummary } from "@/domains/battle/summary";
import type { EventModeKey } from "@/domains/event/modeKey";
import { ModeWinRates } from "~/screens/player/battles/ModeWinRates";
import { RecentSummary } from "~/screens/player/battles/RecentSummary";

/** 카드는 좌우 여백 안의 폭을 다 쓴다. */
const Wide = ({ children }: { children: ReactNode }) => <View style={{ width: "100%" }}>{children}</View>;

const SUMMARY: RecentBattleSummary = {
  counted: 25,
  victories: 15,
  draws: 0,
  defeats: 10,
  winRate: 0.6,
  trophyChange: 84,
  topBrawlers: [],
  roles: [
    { role: "TANK", counted: 3 },
    { role: "DAMAGE_DEALER", counted: 10 },
    { role: "ASSASSIN", counted: 2 },
    { role: "MARKSMAN", counted: 3 },
    { role: "ARTILLERY", counted: 0 },
    { role: "CONTROLLER", counted: 1 },
    { role: "SUPPORT", counted: 6 },
  ],
};
/** 제목 줄이 가장 긴 요약. */
const DRAWS: RecentBattleSummary = { ...SUMMARY, victories: 10, draws: 5, winRate: 0.5, trophyChange: -128 };

export const RECENT_SUMMARY: Record<string, ReactNode> = {
  all: <Wide><RecentSummary summary={SUMMARY} /></Wide>,
  draws: <Wide><RecentSummary summary={DRAWS} /></Wide>,
};

const modeOf = (icon: number, name: string, colorKey: EventModeKey, counted: number, victories: number): ModeBattleSummary => ({
  key: String(icon),
  name,
  colorKey,
  iconUrl: `https://cdn.imstargg.com/event/mode/icon/${icon}.webp`,
  counted,
  victories,
  draws: 0,
  defeats: counted - victories,
  winRate: victories / counted,
});
const MODES = [
  modeOf(2, "하이스트", "heist", 6, 4),
  modeOf(0, "젬그랩", "gem-grab", 6, 4),
  modeOf(6, "솔로 쇼다운", "showdown", 5, 3),
  modeOf(5, "브롤볼", "brawl-ball", 3, 2),
  modeOf(20, "녹아웃", "knockout", 2, 1),
];

export const MODE_WIN_RATES: Record<string, ReactNode> = {
  all: <Wide><ModeWinRates summary={{ modes: MODES, rest: { modes: 3, counted: 3 } }} /></Wide>,
};
