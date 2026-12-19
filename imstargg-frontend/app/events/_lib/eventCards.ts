import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import type { EventModeKey } from "@/domains/event/modeKey";
import { routes } from "@/lib/routes";
import { formatRemaining } from "@/lib/time";

/** 이벤트 카드(README EventCard) 한 장에 쓰는 값. */
export interface EventCardView {
  id: number;
  href: string;
  /** 모드 색 키. 색을 정하지 않은 모드는 null(회색 띠). */
  mode: EventModeKey | null;
  modeName: string;
  modeIconUrl: string | null;
  mapName: string;
  mapImageUrl: string | null;
  /** 남은 시간 칩("8시간 남음"). 경쟁전 맵 · 끝난 이벤트는 null(칩 없음). */
  remaining: string | null;
}

/** 모드가 없는 이벤트의 띠 글자. */
const NO_MODE = "이벤트";

/**
 * 남은 시간 칩 글자: 큰 단위 하나 + '남음'(EventCard 규칙, 상세 머리도 같다). 끝났으면 null 이라 칩을 두지 않는다
 * — 지난 이벤트가 서버 캐시(ISR)에 잠깐 남아도 '종료 남음' 이 나오지 않게.
 */
export function remainingLabel(endTime: string, now: number): string | null {
  if (Date.parse(endTime) <= now) return null;
  return `${formatRemaining(endTime, now)} 남음`;
}

export function toEventCard(event: BattleEvent, remaining: string | null = null): EventCardView {
  return {
    id: event.id,
    href: routes.event(event.id),
    mode: event.mode?.colorKey ?? null,
    modeName: event.mode?.name ?? NO_MODE,
    modeIconUrl: event.mode?.iconImageUrl ?? null,
    mapName: event.mapName,
    mapImageUrl: event.mapImageUrl,
    remaining,
  };
}

/**
 * '현재 진행 중' 카드: 끝나는 순서(같으면 받은 순서, 시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 15장)와 남은 시간 칩.
 * 무엇이 지금 열려 있는지는 서버가 정한다: 끝난 이벤트도 빼지 않고 칩만 뺀다(서버 · 브라우저 카드 수가 같게).
 * 다만 서버가 그릴 때(`renderedAt`) 이미 끝난 것은 맨 뒤로 보낸다. 브라우저 시각(`now`)으로 나누지 않는다: 보는 동안 카드가 자리를 옮기지 않게.
 */
export function rotationCards(rotation: readonly RotationEvent[], { now, renderedAt }: { now: number; renderedAt: number }): EventCardView[] {
  const ended = (r: RotationEvent) => Number(Date.parse(r.endTime) <= renderedAt);
  return [...rotation]
    .sort((a, b) => ended(a) - ended(b) || Date.parse(a.endTime) - Date.parse(b.endTime))
    .map((r) => toEventCard(r.event, remainingLabel(r.endTime, now)));
}

/**
 * 목록을 다시 받을 종료 시각(ms). 아직 한 번도 부르지 않았으면 가장 이른 종료 시각(이미 지났어도 한 번)이고,
 * 부른 뒤로는 부른 시각보다 늦고 아직 지나지 않은 종료 시각 가운데 가장 이른 것이다. 없으면 null.
 * 다시 받은 값이 서버 캐시(ISR)의 옛 목록이어도 다음 종료 시각에 다시 받고, 같은 시각 · 지난 시각은 다시 고르지 않는다(고리 없음).
 */
export function nextRefreshTarget(rotation: readonly RotationEvent[], firedFor: number | null, now: number): number | null {
  const ends = rotation
    .map((r) => Date.parse(r.endTime))
    .filter((t) => firedFor === null || (t > firedFor && t > now));
  return ends.length === 0 ? null : Math.min(...ends);
}
