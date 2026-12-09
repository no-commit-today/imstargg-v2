"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { CircleAlert, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/ds/components";
import type { RenewalResponse } from "@/domains/renewal/dto";
import type { RenewalType } from "@/domains/renewal/model";
import { useRenewal } from "@/domains/renewal/queries";
import { formatRelativeTime } from "@/lib/time";

export interface RenewalButtonProps {
  type: RenewalType;
  tag: string;
  /** 서버가 먼저 읽은 갱신 상태(응답 그대로, 404 는 null). */
  initial: RenewalResponse | null;
  /**
   * 갱신 상태가 시각을 주지 않을 때(진행 중 · 실패 · 지연으로 화면이 열린 경우) 보일 지난 갱신 시각.
   * 화면이 가진 프로필의 갱신 시각을 넘긴다.
   */
  renewedAt?: string | null;
  /** 1024 미만 프로필 줄 오른쪽 끝(`isg-refresh--end`). */
  end?: boolean;
}

type View = "ready" | "running" | "delayed" | "failed" | "none";

/** 기본 버튼 글자. 클럽에는 전적이 없어 '갱신'이다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 42장, 와이어프레임). */
const IDLE_LABEL: Record<RenewalType, string> = { player: "전적 갱신", club: "갱신" };

/** 플레이어 · 클럽 머리의 갱신 버튼과 상태 문구(README RenewalButton). 완료되면 서버 화면을 다시 그린다. */
export function RenewalButton({ type, tag, initial, renewedAt: fallback = null, end }: RenewalButtonProps) {
  const router = useRouter();
  const { state, trigger, triggering, triggerFailed } = useRenewal(type, tag, {
    initial,
    onCompleted: () => router.refresh(),
  });

  // 진행 중에도 지난 갱신 시각을 그대로 둔다: 완료로 본 시각을 기억해 둔다.
  const [seen, setSeen] = useState<string | null>(null);
  if (state.type === "completed" && state.renewedAt && state.renewedAt !== seen) setSeen(state.renewedAt);
  const lastAt = (state.type === "completed" ? state.renewedAt : null) ?? seen ?? fallback;

  const view: View = triggering
    ? "running"
    : triggerFailed
      ? "failed"
      : state.type === "running"
        ? "running"
        : state.type === "delayed"
          ? "delayed"
          : state.type === "failed"
            ? "failed"
            : lastAt
              ? "ready"
              : "none";

  const time = lastAt ? `최근 업데이트: ${formatRelativeTime(lastAt)}` : "최근 업데이트 없음";
  const retry = view === "delayed" || view === "failed";

  return (
    <div className={clsx("isg-refresh", end && "isg-refresh--end")} data-state={view}>
      <Button
        variant="primary"
        icon={view === "running" ? LoaderCircle : RefreshCw}
        busy={view === "running"}
        onClick={trigger}
      >
        {view === "running" ? "갱신 중…" : retry ? "다시 시도" : IDLE_LABEL[type]}
      </Button>
      <div className="isg-refresh__info">
        <p className="isg-refresh__meta" role="status" suppressHydrationWarning>
          {retry ? <CircleAlert className="isg-icon isg-icon--sm" aria-hidden="true" /> : null}
          {view === "delayed"
            ? "갱신이 지연되고 있어요"
            : view === "failed"
              ? lastAt
                ? `갱신하지 못했어요 · ${time}`
                : "갱신하지 못했어요"
              : time}
        </p>
      </div>
    </div>
  );
}
