import { useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { recentOf } from "@/features/search/recentOf";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { Gutter } from "~/ds/Gutter";
import { PageState } from "~/ds/StateView";
import { space } from "~/ds/tokens";
import { ScreenFailure } from "~/features/screen/ScreenFailure";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { useOpenMenu } from "~/features/screen/useOpenMenu";
import { updateRecent } from "~/platform/recents";
import { MapHero } from "./MapHero";
import { RankEvent } from "./RankEvent";
import { ResultEvent } from "./ResultEvent";
import { StateCard } from "./StateCard";
import { useEvent, type ShownEvent } from "./useEvent";
import type { InitialFilter } from "./useStatsFilterState";

/** 이벤트 상세. 숫자가 아닌 주소의 id 는 null 이고 조회를 만들지 않는다. */
export function EventScreen({ id, ...initial }: InitialFilter & { id: number | null }): ReactNode {
  return id === null ? <NotFound /> : <StoredEvent id={id} initial={initial} />;
}

/** 없음 화면 · 실패 · 통계의 종류를 가른다. */
function StoredEvent({ id, initial }: { id: number; initial: InitialFilter }) {
  const client = useQueryClient();
  const { shown, detail } = useEvent(id);
  const event = shown?.event;

  useEffect(() => {
    if (!event) return;
    const { type, key, name, imageUrl, sub } = recentOf.event(event);
    updateRecent(type, key, { name, imageUrl, sub });
  }, [event]);

  const onRefresh = () => client.invalidateQueries();
  if (shown === null) return <NotFound onRefresh={onRefresh} />;
  if (!shown && (detail.offline || detail.failed)) return <ScreenFailure retrying={detail.retrying} onRetry={detail.retry} />;
  // 종류를 몰라 표의 열을 고를 수 없으므로 표의 자리는 비워 둔다
  if (!shown) return <NoStats shown={undefined} onRefresh={onRefresh} />;
  switch (shown.event.mode?.resultType) {
    case "RESULT":
      return <ResultEvent shown={shown} initial={initial} onRefresh={onRefresh} />;
    case "RANK":
      return <RankEvent shown={shown} initial={initial} onRefresh={onRefresh} />;
    default:
      return (
        <NoStats shown={shown} onRefresh={onRefresh}>
          <StateCard type="unsupported" message="이 모드는 통계를 제공하지 않아요" />
        </NoStats>
      );
  }
}

/** 이벤트를 모르는 동안과, 통계를 모으지 않는 이벤트. */
function NoStats({ shown, onRefresh, children }: { shown: ShownEvent | undefined; onRefresh: () => Promise<unknown>; children?: ReactNode }) {
  return (
    <ScreenScroll
      menu="events"
      parent
      onRefresh={onRefresh}
      head={
        <Gutter style={styles.head}>
          <MapHero shown={shown} tracked={false} stats={shown ? null : "waiting"} withBest={false} onPressBrawler={() => undefined} />
        </Gutter>
      }
    >
      {children}
    </ScreenScroll>
  );
}

function NotFound({ onRefresh }: { onRefresh?: () => Promise<unknown> }) {
  const openMenu = useOpenMenu();
  return (
    <ScreenScroll menu={null} onRefresh={onRefresh}>
      <Gutter style={styles.notFound}>
        <PageState
          type="not-found"
          code="404"
          title="이벤트를 찾을 수 없어요"
          actions={<Button variant="primary" role="link" onPress={() => openMenu(routes.events())}>이벤트 목록</Button>}
        />
      </Gutter>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  head: { paddingVertical: space[12] },
  notFound: { paddingTop: space[16] },
});
