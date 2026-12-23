import { eventApi } from "@/domains/event/api";
import { toBattleEvent, toRotationEvent, type BattleEvent, type RotationEvent } from "@/domains/event/model";

export interface EventsPageData {
  /** 지금 열린 이벤트(받은 순서 그대로, 끝나는 순서로 놓는 것은 화면이 한다). */
  rotation: RotationEvent[];
  /** 이번 경쟁전 시즌의 맵. 받지 못하면 빈 목록이다. */
  ranked: BattleEvent[];
  /**
   * 서버가 그린 시각(ms). 남은 시간 칩의 첫 글자를 이 시각으로 계산해 수화 때 서버 HTML 과 같게 하고,
   * 붙은 뒤 브라우저 시각으로 바꾼다(CDN 에 잠깐 남아 그린 지 시간이 지났을 수 있다).
   */
  renderedAt: number;
}

/**
 * `/events` 첫 데이터: 로테이션 · 경쟁전 맵을 함께 부른다(no-store: 나이는 CDN 시간만으로 정한다, next.config.ts).
 * 로테이션 실패는 삼키지 않는다(서버 GET 은 두 번 다시 시도한 뒤 던져 오류 화면을 그린다).
 * 경쟁전 맵은 실패해도 목록을 그린다(`rankedOrEmpty`).
 */
export async function loadEventsPage(): Promise<EventsPageData> {
  const [rotation, ranked] = await Promise.all([
    eventApi.rotation({ cache: "no-store" }),
    eventApi.rankedOrEmpty({ cache: "no-store" }),
  ]);
  return {
    rotation: rotation.content.map(toRotationEvent),
    ranked: ranked.content.map(toBattleEvent),
    renderedAt: Date.now(),
  };
}
