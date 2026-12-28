import type { RotationEvent } from "@/domains/event/model";

/*
 * 홈의 '지금 진행 중' 에 놓을 이벤트. 이벤트 목록을 처음 열었을 때와 같은 순서여야 한다(DS README HomeStrip).
 * 다른 주소의 `_lib` 는 부르지 않으므로 계산을 짧게 되풀이하고, 같은 순서인지는 homeStrips.test.ts 가 지킨다.
 */

/** 모든 이벤트를 곧 끝나는 순서로. 서버가 그릴 때 이미 끝난 것은 뒤로 보낸다. */
export function soonestEvents(rotation: readonly RotationEvent[], renderedAt: number): RotationEvent[] {
  const ended = (r: RotationEvent) => Number(Date.parse(r.endTime) <= renderedAt);
  return [...rotation].sort((a, b) => ended(a) - ended(b) || Date.parse(a.endTime) - Date.parse(b.endTime));
}
