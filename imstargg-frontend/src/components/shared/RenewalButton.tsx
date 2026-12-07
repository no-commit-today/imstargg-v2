"use client";

import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { useRenewal } from "@/domains/renewal/queries";
import type { RenewalKind } from "@/domains/renewal/model";

const ARIA: Record<RenewalKind, string> = {
  player: "플레이어 정보 갱신",
  club: "클럽 정보 갱신",
};

export function RenewalButton({ kind, tag }: { kind: RenewalKind; tag: string }) {
  const { state, trigger, triggering } = useRenewal(kind, tag);
  // 서버 규칙(Renewal.canRenew): 끝난 상태(COMPLETED · NOT_FOUND · FAILED)는 늘 갱신 가능, 진행 중에만 막힌다.
  // 그래서 비활성은 triggering · running 뿐이다.
  // delayed(진행 중이지만 백엔드가 멈춘 것으로 판정)면 재시도를 허용한다 — 멈춘 갱신의 유일한 UI 복구 경로
  const busy = triggering || state.kind === "running";
  const disabled = busy;
  return (
    <Button type="button" variant="default" size="sm" disabled={disabled} onClick={trigger} aria-label={ARIA[kind]}>
      <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} />
      <span className="ml-2">{busy ? "갱신 중…" : "갱신"}</span>
    </Button>
  );
}
