import type { RenewalType } from "@/domains/renewal/model";
import { normalizeTag } from "@/lib/tag";

/**
 * 목록(랭킹 · 전투 참가자 · 클럽 멤버 …)에서 누른 대상. 저장돼 있지 않으면 없음 화면(EntityNotFound)이 이 표시를 읽어
 * [불러오기] 를 누르지 않아도 갱신을 요청한다. 목록에 나온 대상은 게임에 있는 것이 거의 확실해서다.
 *
 * 탭의 메모리에만 둔다. 주소나 저장소에 남기면 공유한 주소 · 새로고침 · 검색 로봇이 갱신을 일으킨다.
 */
let opened: string | null = null;

function keyOf(type: RenewalType, tag: string): string {
  return `${type}:${normalizeTag(tag)}`;
}

/** 목록에서 이 대상을 눌렀다고 남긴다. 마지막 하나만 둔다. */
export function markListOpen(type: RenewalType, tag: string): void {
  opened = keyOf(type, tag);
}

/** 남은 표시가 이 대상의 것인가(지우지 않는다). */
export function isListOpen(type: RenewalType, tag: string): boolean {
  return opened === keyOf(type, tag);
}

/** 이 대상의 표시면 지우고 true. 다른 대상의 표시면 그대로 두고 false. */
export function takeListOpen(type: RenewalType, tag: string): boolean {
  if (!isListOpen(type, tag)) return false;
  opened = null;
  return true;
}
