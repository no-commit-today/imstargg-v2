import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { routes } from "@/lib/routes";
import { useFontScale } from "~/ds/fontScale";
import { CONTENT_MAX, Gutter } from "~/ds/Gutter";
import { sizes, space } from "~/ds/tokens";
import { pickRateFits } from "~/features/brawler-table/brawlerColumns";
import { LoadingRows } from "~/features/brawler-table/LoadingRows";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { MapHero } from "./MapHero";
import { FailureCard, StateCard } from "./StateCard";
import type { ShownEvent } from "./useEvent";
import { useStatsFilterState, type InitialFilter } from "./useStatsFilterState";

type Props = { shown: ShownEvent; initial: InitialFilter; onRefresh: () => Promise<unknown> };

/** 승패로 겨루는 이벤트의 상세. */
export function ResultEvent({ shown, initial, onRefresh }: Props): ReactNode {
  const router = useRouter();
  const { preparing, blocked, bar } = useStatsFilterState(initial);
  const { width } = useWindowDimensions();
  const showPickRate = pickRateFits(Math.min(width, CONTENT_MAX) - 2 * sizes["gutter-mobile"], useFontScale());

  let body: ReactNode;
  if (preparing) body = <StateCard type="preparing" message="통계를 준비하고 있어요" />;
  else if (blocked) body = <FailureCard {...blocked} />;
  else body = <Gutter><LoadingRows showPickRate={showPickRate} /></Gutter>;

  return (
    <ScreenScroll
      menu="events"
      parent
      onRefresh={onRefresh}
      head={
        <Gutter style={styles.head}>
          <MapHero shown={shown} tracked stats={preparing || blocked ? null : "waiting"} withBest onPressBrawler={(id) => router.navigate(routes.brawler(id))} />
          {bar}
        </Gutter>
      }
    >
      {body}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({ head: { gap: space[12], paddingVertical: space[12] } });
