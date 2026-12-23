"use client";

import { StateView } from "@/ds/components";
import type { EventPageData } from "../_lib/loadEventPage";
import { MapHero, type MapHeroEvent } from "./MapHero";
import { RankStats } from "./RankStats";
import { RecentEventUpdate } from "./RecentEventUpdate";
import { ResultStats } from "./ResultStats";
import { StateCard, StatsTitle } from "./StatsParts";

/**
 * 이벤트 상세 화면(보드 MapDesktop · MapMobile)의 본문. 차례: (경로 · 머리) → 필터 → '이벤트 통계' → 표 → 광고.
 * 통계는 모드의 통계 유형으로 가른다: 결과형(이벤트 · 모든 이벤트 1인 통계, 전체 대비 %p), 순위형(평균 순위),
 * 통계를 모으지 않는 모드(미지원 상태, 필터 · 광고 없음, 통계 쿼리를 두지 않는다).
 * 머리의 전투 수 · 갱신 시각 · 셋은 보이는 표의 값이라 통계 부품이 머리를 그린다.
 */
export function EventScreen({ event, endTime, renderedAt, ranked, stats }: EventPageData) {
  const hero: MapHeroEvent = { event, endTime, renderedAt, ranked };
  return (
    <>
      <RecentEventUpdate event={event} />
      {stats.type === "result" ? (
        <ResultStats hero={hero} patches={stats.patches} event={stats.event} overall={stats.overall} />
      ) : stats.type === "rank" ? (
        <RankStats hero={hero} patches={stats.patches} rank={stats.rank} />
      ) : (
        <>
          <MapHero {...hero} tracked={false} />
          <StatsTitle />
          <StateCard>
            <StateView type="unsupported" />
          </StateCard>
        </>
      )}
    </>
  );
}
