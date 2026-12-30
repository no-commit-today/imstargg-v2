import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { Gutter } from "~/ds/Gutter";
import { space } from "~/ds/tokens";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { MapHero } from "./MapHero";
import { FailureCard, StateCard } from "./StateCard";
import type { ShownEvent } from "./useEvent";
import { useStatsFilterState, type InitialFilter } from "./useStatsFilterState";

type Props = { shown: ShownEvent; initial: InitialFilter; onRefresh: () => Promise<unknown> };

/** 순위로 겨루는 이벤트의 상세. */
export function RankEvent({ shown, initial, onRefresh }: Props): ReactNode {
  const { preparing, blocked, bar } = useStatsFilterState(initial);

  let body: ReactNode;
  if (preparing) body = <StateCard type="preparing" message="통계를 준비하고 있어요" />;
  else if (blocked) body = <FailureCard {...blocked} />;

  return (
    <ScreenScroll
      menu="events"
      parent
      onRefresh={onRefresh}
      head={
        <Gutter style={styles.head}>
          <MapHero shown={shown} tracked stats={preparing || blocked ? null : "waiting"} withBest={false} onPressBrawler={() => undefined} />
          {bar}
        </Gutter>
      }
    >
      {body}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({ head: { gap: space[12], paddingVertical: space[12] } });
