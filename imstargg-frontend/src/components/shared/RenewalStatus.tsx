"use client";

import { useRenewal } from "@/domains/renewal/queries";
import type { RenewalKind } from "@/domains/renewal/model";
import { formatRelativeTime } from "@/lib/time";

export function RenewalStatus({ kind, tag }: { kind: RenewalKind; tag: string }) {
  const { state, triggerFailed } = useRenewal(kind, tag);
  const text = (() => {
    if (triggerFailed) return "갱신 실패 — 잠시 후 다시 시도해 주세요";
    switch (state.kind) {
      case "delayed":
        return "갱신이 지연되고 있어요 — 다시 시도해 주세요";
      case "running":
        return "최근 업데이트: 진행 중…";
      case "failed":
        return "갱신 실패 — 잠시 후 다시 시도해 주세요";
      case "completed":
        return state.renewedAt
          ? `최근 업데이트: ${formatRelativeTime(state.renewedAt)}`
          : "최근 업데이트 없음";
      default:
        return "최근 업데이트 없음";
    }
  })();
  return <span className="text-sm text-[#5C6271]">{text}</span>;
}
