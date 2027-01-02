import { unstable_rethrow } from "next/navigation";

/** Next 의 내부 오류(notFound · redirect · 동적 렌더 신호)는 삼키지 않고 다시 던진다. */
export function rethrowIfNextError(e: unknown): void {
  unstable_rethrow(e);
}
