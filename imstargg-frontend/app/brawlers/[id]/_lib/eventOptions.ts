import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import type { SelectOption } from "@/ds/components";

/**
 * 머리 지표의 이벤트 셀렉트에 둘 이벤트(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절 · 4절 4): 지금 열린 맵(로테이션) → 경쟁전 맵 차례.
 * 두 목록에 같은 이벤트가 있으면 지금 열린 맵 쪽에만 둔다. 머리 지표(티어 · 승률 · 픽률)는 결과형 1인 통계라
 * 결과형 모드의 이벤트만 둔다(순위형 · 통계를 모으지 않는 모드는 고르면 늘 데이터 부족이다).
 */
export function selectableEvents(rotation: readonly RotationEvent[], ranked: readonly BattleEvent[]): BattleEvent[] {
  const seen = new Set<number>();
  const out: BattleEvent[] = [];
  for (const e of [...rotation.map((r) => r.event), ...ranked]) {
    if (seen.has(e.id) || e.mode?.resultType !== "RESULT") continue;
    seen.add(e.id);
    out.push(e);
  }
  return out;
}

export const ALL_EVENTS_LABEL = "모든 이벤트";

/** 셀렉트 옵션. 값 "" 이 모든 이벤트(주소에서 뺀다, 그림 없음). DS Select 에 묶음 머리가 없어 한 목록이다. */
export function toEventOptions(events: readonly BattleEvent[]): SelectOption[] {
  return [
    { value: "", label: ALL_EVENTS_LABEL },
    ...events.map((e) => ({
      value: String(e.id),
      label: e.mode ? `${e.mode.name} · ${e.mapName}` : e.mapName,
      iconUrl: e.mode?.iconImageUrl ?? undefined,
    })),
  ];
}

/** 주소의 `event` 가 목록에 있을 때만 그 이벤트다. 지난 이벤트 · 모르는 id 는 모든 이벤트(null)로 읽는다. */
export function parseEventChoice(events: readonly BattleEvent[], eventId: number | null | undefined): number | null {
  if (eventId == null) return null;
  return events.some((e) => e.id === eventId) ? eventId : null;
}
