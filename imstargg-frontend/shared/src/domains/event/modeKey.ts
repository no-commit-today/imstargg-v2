/**
 * 모드 색 키(디자인 시스템 ModeLabel `data-mode`). 어느 모드가 어느 키인지는 core-api 가 모드 응답의 `colorKey` 로 정한다.
 * 도메인은 디자인 시스템을 import 하지 않아 키 이름을 여기에 따로 둔다(같은 글자인지는 테스트가 본다).
 */
export const EVENT_MODE_KEYS = [
  "gem-grab",
  "heist",
  "bounty",
  "brawl-ball",
  "showdown",
  "hot-zone",
  "knockout",
  "brawl-hockey",
  "clean-out",
] as const;
export type EventModeKey = (typeof EVENT_MODE_KEYS)[number];

/** 응답의 `colorKey` → 모드 색 키. 색을 정하지 않은 모드(null) · 모르는 키는 null(회색 띠). */
export function toEventModeKey(colorKey: string | null | undefined): EventModeKey | null {
  return (EVENT_MODE_KEYS as readonly string[]).includes(colorKey ?? "") ? (colorKey as EventModeKey) : null;
}
