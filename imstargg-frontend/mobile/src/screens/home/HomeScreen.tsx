import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StyleSheet } from "react-native";
import { eventQueries } from "@/domains/event/queries";
import { soonestEvents } from "@/domains/event/rotation";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { Gutter } from "~/ds/Gutter";
import { StateView } from "~/ds/StateView";
import { space } from "~/ds/tokens";
import { FeedbackLink } from "~/features/feedback/FeedbackLink";
import { Footer } from "~/features/screen/Footer";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { useIsOnline } from "~/platform/useIsOnline";
import { useRetry } from "~/platform/useRetry";
import { HomeHero } from "./HomeHero";
import { HomeSection } from "./HomeSection";
import { RotationRail, RotationRailSkeleton } from "./RotationRail";
import { TopBrawlers, TopBrawlersSkeleton } from "./TopBrawlers";
import { useTopBrawlers } from "./useTopBrawlers";

/** 홈. 값이 비었거나 받지 못한 묶음은 조용히 뺀다. */
export function HomeScreen() {
  const client = useQueryClient();
  const online = useIsOnline();
  const events = useQuery(eventQueries.rotation());
  const { offline, failed, retry, retrying, data } = useRetry(events);
  // 지금 시각으로 하면 보고 있는 동안 카드가 자리를 바꾼다
  const rotation = data && soonestEvents(data, events.dataUpdatedAt);
  const tops = useTopBrawlers();

  const eventCards = rotation ? rotation.length > 0 && <RotationRail rotation={rotation} /> : !offline && !failed && <RotationRailSkeleton />;
  const topCards = tops.data ? tops.data.length > 0 && <TopBrawlers tops={tops.data} /> : online && !tops.isError && <TopBrawlersSkeleton />;
  return (
    <ScreenScroll menu={null} variant="home" head={<HomeHero />} onRefresh={() => client.invalidateQueries()} footer={<Footer feedback={<FeedbackLink />} />}>
      <Gutter style={styles.content}>
        {offline && !tops.data ? (
          <Card flush>
            <StateView
              type="offline"
              message="인터넷에 연결되지 않았어요"
              action={<Button variant="secondary" busy={retrying} onPress={retry}>다시 시도</Button>}
            />
          </Card>
        ) : null}
        {eventCards ? <HomeSection title="지금 진행 중" more="이벤트 전체" href={routes.events()}>{eventCards}</HomeSection> : null}
        {topCards ? <HomeSection title="이번 패치 티어 상위" more="브롤러 전체" href={routes.brawlers()}>{topCards}</HomeSection> : null}
      </Gutter>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  // 틀이 하단 앞에 32 를 더 비운다
  content: { gap: space[24], paddingTop: space[20], paddingBottom: space[8] },
});
