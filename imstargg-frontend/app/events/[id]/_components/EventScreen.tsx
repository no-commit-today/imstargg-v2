"use client";

import { StateView } from "@/ds/components";
import { useNow } from "@/web/useNow";
import { remainingLabel, toEventCard } from "../../_lib/eventCards";
import type { EventPageData } from "../_lib/loadEventPage";
import { EventHero } from "./EventHero";
import { RankStats } from "./RankStats";
import { RecentEventUpdate } from "./RecentEventUpdate";
import { ResultStats } from "./ResultStats";
import { StateCard, StatsTitle } from "./StatsParts";

/**
 * 이벤트 상세 화면(보드 MapDesktop · MapMobile)의 본문. 차례: (경로 · 머리 카드 · 상태 칩) → 필터 · 메타 줄 → '이벤트 통계' → 표 → 광고.
 * 통계는 모드의 통계 유형으로 가른다: 결과형(이벤트 · 모든 이벤트 1인 통계, 전체 대비 %p), 순위형(평균 순위),
 * 통계를 모으지 않는 모드(미지원 상태, 필터 · 메타 줄 · 광고 없음, 통계 쿼리를 두지 않는다).
 */
export function EventScreen({ event, endTime, renderedAt, ranked, stats }: EventPageData) {
  const now = useNow(renderedAt);
  const card = toEventCard(event, endTime ? remainingLabel(endTime, now) : null);
  // 상태 칩은 '통계가 지금 쌓이는지'다: 통계를 모으지 않는 모드에는 두지 않는다.
  const tracked = stats.type !== "unsupported";
  return (
    <>
      <RecentEventUpdate event={event} />
      <EventHero card={card} live={tracked && card.remaining !== null} ranked={tracked && ranked} />
      {stats.type === "result" ? (
        <ResultStats eventId={event.id} patches={stats.patches} event={stats.event} overall={stats.overall} renderedAt={renderedAt} />
      ) : stats.type === "rank" ? (
        <RankStats eventId={event.id} patches={stats.patches} rank={stats.rank} renderedAt={renderedAt} />
      ) : (
        <>
          <StatsTitle />
          <StateCard>
            <StateView type="unsupported" />
          </StateCard>
        </>
      )}
    </>
  );
}
