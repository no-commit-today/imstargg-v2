import type { RotationEvent } from "@/domains/event/model";

/**
 * 모든 이벤트를 곧 끝나는 순서로(같으면 받은 순서). `renderedAt`(목록을 받아 그린 시각)에 이미 끝난 것은 뒤로 보낸다.
 * 홈의 '지금 진행 중' 과 이벤트 목록이 같은 차례다(DS README HomeStrip).
 */
export function soonestEvents(rotation: readonly RotationEvent[], renderedAt: number): RotationEvent[] {
  const ended = (r: RotationEvent) => Number(Date.parse(r.endTime) <= renderedAt);
  return [...rotation].sort((a, b) => ended(a) - ended(b) || Date.parse(a.endTime) - Date.parse(b.endTime));
}
