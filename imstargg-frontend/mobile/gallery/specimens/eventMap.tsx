import type { ReactNode } from "react";
import { View } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { space } from "~/ds/tokens";
import { EventMap } from "~/features/event-map/EventMap";

const CDN = "https://cdn.imstargg.com/event";

/** 이벤트 목록의 카드 셋이 380 을 사이 8 로 나눈 폭과, 그 카드의 맵 자리. */
const Cell = ({ children }: { children: ReactNode }) => <View style={{ width: (380 - space[8] * 2) / 3, aspectRatio: 4 / 5 }}>{children}</View>;

const eventOf = (id: number, mapName: string, mode: NonNullable<BattleEvent["mode"]>, mapImageUrl: string | null = `${CDN}/map/${id}.webp`): BattleEvent => ({ id, mapName, mapImageUrl, mode });
const GEM_GRAB = { id: 0, name: "젬그랩", iconImageUrl: `${CDN}/mode/icon/0.webp`, resultType: "RESULT", colorKey: "gem-grab" } as const;
const KNOCKOUT_5V5 = { id: 35, name: "5대5 녹아웃", iconImageUrl: `${CDN}/mode/icon/35.webp`, resultType: null, colorKey: "knockout" } as const;
const HEIST = { id: 2, name: "하이스트", iconImageUrl: `${CDN}/mode/icon/2.webp`, resultType: "RESULT", colorKey: "heist" } as const;

export const EVENT_MAP: Record<string, ReactNode> = {
  portrait: <Cell><EventMap event={eventOf(15000007, "암석 광산", GEM_GRAB)} left="48분 남음" /></Cell>,
  square: <Cell><EventMap event={eventOf(15001102, "수천 걸음의 여정", KNOCKOUT_5V5)} left="48분 남음" /></Cell>,
  "no-image": <Cell><EventMap event={eventOf(15000007, "암석 광산", GEM_GRAB, null)} left="48분 남음" /></Cell>,
  ended: <Cell><EventMap event={eventOf(15000053, "뜨거운 감자", HEIST)} left={null} /></Cell>,
};
