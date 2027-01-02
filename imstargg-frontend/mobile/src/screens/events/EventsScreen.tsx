import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import { soonestEvents } from "@/domains/event/rotation";
import { routes } from "@/lib/routes";
import { remainingLabel } from "@/lib/time";
import { Card } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { PageHead } from "~/ds/PageHead";
import { StateView } from "~/ds/StateView";
import { Text } from "~/ds/Text";
import { sizes, space } from "~/ds/tokens";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { useNow } from "~/platform/useNow";
import { useRetry } from "~/platform/useRetry";
import { EventCard, EventCardSkeleton } from "./EventCard";
import { cardWidth, columnsOf, GRID_GAP } from "./eventGrid";

/** 이벤트 목록 화면. 경쟁전 맵은 비었거나 받지 못하면 조용히 뺀다. */
export function EventsScreen(): ReactNode {
  const client = useQueryClient();
  const router = useRouter();
  const events = useQuery(eventQueries.rotation());
  const { offline, failed, retrying, retry, data } = useRetry(events);
  const ranked = useRetry(useQuery(eventQueries.ranked()));
  const openEvent = useCallback((id: number) => router.navigate(routes.event(id)), [router]);

  if (offline || failed) {
    // 경쟁전 맵의 실패는 보이지 않아 따로 다시 받을 길이 없다
    const retryAll = () => {
      retry();
      ranked.retry();
    };
    return <ScreenFailure retrying={retrying} onRetry={retryAll} />;
  }

  // 지금 시각으로 하면 보고 있는 동안 카드가 자리를 바꾼다
  const rotation = data && soonestEvents(data, events.dataUpdatedAt);
  const hasRanked = ranked.data ? ranked.data.length > 0 : !ranked.offline && !ranked.failed;
  return (
    <ScreenScroll menu="events" onRefresh={() => client.invalidateQueries()}>
      <Gutter style={styles.page}>
        <PageHead title="이벤트" description="맵을 누르면 그 맵에서 강한 브롤러를 볼 수 있어요" />
        <EventSection title="현재 진행 중" description="곧 끝나는 맵부터 보여요">
          {rotation?.length === 0 ? (
            <Card flush><StateView type="empty" message="진행 중인 이벤트가 없어요" /></Card>
          ) : (
            <RotationGrid rotation={rotation} onPress={openEvent} />
          )}
        </EventSection>
        {hasRanked ? (
          <EventSection title="경쟁전 맵" description="이번 시즌 경쟁전에 나오는 맵이에요">
            <EventGrid events={ranked.data?.map((event) => ({ event, left: null }))} waiting={6} onPress={openEvent} />
          </EventSection>
        ) : null}
      </Gutter>
    </ScreenScroll>
  );
}

function EventSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.title}>
        <Text type="title-section" role="heading">{title}</Text>
        <Text type="caption" color="ink-2">{description}</Text>
      </View>
      {children}
    </View>
  );
}

type OnPress = (id: number) => void;

/** 지금 진행 중인 이벤트. 시계를 여기서 한 번만 읽어 남은 시간의 글이 바뀐 카드만 다시 그린다. */
function RotationGrid({ rotation, onPress }: { rotation: readonly RotationEvent[] | undefined; onPress: OnPress }) {
  const now = useNow();
  return <EventGrid events={rotation?.map(({ event, endTime }) => ({ event, left: remainingLabel(endTime, now) }))} waiting={9} onPress={onPress} />;
}

type EventGridProps = {
  /** 받는 중이면 undefined. */
  events: readonly { event: BattleEvent; left: string | null }[] | undefined;
  /** 받는 동안 두는 카드의 수. */
  waiting: number;
  onPress: OnPress;
};

/** 폭에 드는 만큼씩 늘어놓은 카드. */
function EventGrid({ events, waiting, onPress }: EventGridProps) {
  const room = Math.min(useWindowDimensions().width, CONTENT_MAX) - 2 * sizes["gutter-mobile"];
  const width = cardWidth(room, columnsOf(room, useFontScale()));
  return (
    <View aria-busy={!events} style={styles.grid}>
      {events
        ? events.map(({ event, left }) => <EventCard key={event.id} event={event} left={left} width={width} onPress={onPress} />)
        : Array.from({ length: waiting }, (_, i) => <EventCardSkeleton key={i} width={width} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space[20], paddingTop: space[12] },
  section: { gap: space[12] },
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space[8] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
});
