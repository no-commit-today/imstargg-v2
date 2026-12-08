import { isValidTag, normalizeTag } from "@/lib/tag";

/**
 * 플레이어 OG 카드의 '기록 없음' 글자. 게임 태그 꼴이 아니면 주소의 글자를 카드에 싣지 않는다
 * (아무 글자나 담긴 ImStarGG 공유 카드를 만들 수 없게): 고정 문구만 준다.
 */
export function playerOgFallbackText(tag: string): { name: string; tag?: string } {
  if (!isValidTag(tag)) return { name: "게임에 없는 플레이어 태그예요" };
  return { name: "플레이어 기록이 아직 없어요", tag: normalizeTag(tag) };
}
