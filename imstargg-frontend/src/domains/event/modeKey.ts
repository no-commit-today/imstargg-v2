/**
 * 모드 색 키(디자인 시스템 ModeLabel `data-mode`). 같은 모드의 다른 판(5대5 · 2대2 등)도 같은 키다.
 * 도메인은 디자인 시스템을 import 하지 않아 이름을 여기에 따로 둔다(같은 글자인지는 테스트가 본다).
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

/**
 * 키마다 게임 모드 번호(`BattleEventMode.id`). 묶음은 백엔드의 모드 색 시딩(V260605 `battle_event_mode.color`)의
 * 계열과 같다. 클린 아웃은 게임의 WIPEOUT 계열이다. 그 밖의 모드(바스켓 브롤 · 브롤 아레나 · 기간 한정 모드)는 색이 없다.
 */
const MODE_FAMILIES: Record<EventModeKey, readonly number[]> = {
  "gem-grab": [0, 33, 46, 65],
  heist: [2],
  bounty: [3],
  "brawl-ball": [5, 32, 49],
  showdown: [6, 9, 38, 67, 72, 78],
  "hot-zone": [17, 51],
  knockout: [20, 35, 50],
  "brawl-hockey": [45, 53, 57],
  "clean-out": [25, 31, 66],
};

const KEY_BY_MODE_ID = new Map<number, EventModeKey>(
  EVENT_MODE_KEYS.flatMap((key) => MODE_FAMILIES[key].map((id) => [id, key] as const)),
);

/** 모드 번호 → 모드 색 키. 색을 정하지 않은 모드 · 모드 없음은 null(회색 띠). 젬그랩이 0 이라 참거짓으로 가르지 않는다. */
export function eventModeKey(modeId: number | null | undefined): EventModeKey | null {
  if (modeId == null) return null;
  return KEY_BY_MODE_ID.get(modeId) ?? null;
}
