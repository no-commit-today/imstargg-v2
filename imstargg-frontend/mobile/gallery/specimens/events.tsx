import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import type { BattleEvent } from "@/domains/event/model";
import { useFontScale } from "~/ds/fontScale";
import { sizes } from "~/ds/tokens";
import { EventCard, EventCardSkeleton } from "~/screens/events/EventCard";
import { cardWidth, columnsOf } from "~/screens/events/eventGrid";

const CDN = "https://cdn.imstargg.com/event";
const ignore = () => undefined;

/** 이 화면의 목록에서 카드 하나의 폭. */
function useCardWidth(): number {
  const room = useWindowDimensions().width - 2 * sizes["gutter-mobile"];
  return cardWidth(room, columnsOf(room, useFontScale()));
}

type Mode = NonNullable<BattleEvent["mode"]>;
const modeOf = (id: number, name: string, resultType: Mode["resultType"], colorKey: Mode["colorKey"]): Mode => ({ id, name, iconImageUrl: `${CDN}/mode/icon/${id}.webp`, resultType, colorKey });
const eventOf = (id: number, mapName: string, mode: Mode): BattleEvent => ({ id, mapName, mapImageUrl: `${CDN}/map/${id}.webp`, mode });

const One = ({ event, left }: { event: BattleEvent; left: string | null }) => <EventCard event={event} left={left} width={useCardWidth()} onPress={ignore} />;
const Waiting = () => <View aria-busy><EventCardSkeleton width={useCardWidth()} /></View>;

export const EVENT_CARD: Record<string, ReactNode> = {
  "gem-grab": <One event={eventOf(15000007, "암석 광산", modeOf(0, "젬그랩", "RESULT", "gem-grab"))} left="48분 남음" />,
  "no-color": <One event={eventOf(15000387, "역전", modeOf(22, "바스켓 브롤", "RESULT", null))} left="4시간 남음" />,
  ranked: <One event={eventOf(15000053, "뜨거운 감자", modeOf(2, "하이스트", "RESULT", "heist"))} left={null} />,
  // 저마다 가장 긴 모드 이름 · 맵 이름 · 남은 시간이다
  long: <One event={eventOf(15001102, "수천 걸음의 여정", modeOf(31, "5대5 클린 아웃", null, "clean-out"))} left="1분 미만 남음" />,
  waiting: <Waiting />,
};
