import type { MessagesResponse } from "@/api/types";

/**
 * ko → en → 원본 이름(게임 API 의 영어 이름) → 모르는 언어 순으로 고른다.
 * 모르는 언어는 백엔드가 프론트보다 먼저 언어를 더한 경우에만 온다.
 */
export function pickName(
  messages: MessagesResponse | undefined | null,
  fallback?: string | null,
): string {
  return (
    messages?.ko ??
    messages?.en ??
    fallback ??
    (messages ? Object.values(messages)[0] : undefined) ??
    "(unknown)"
  );
}
