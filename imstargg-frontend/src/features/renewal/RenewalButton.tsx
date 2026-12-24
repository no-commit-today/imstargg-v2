"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check, CircleAlert, LoaderCircle, RefreshCw } from "lucide-react";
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
  /** 744 미만 프로필 줄 오른쪽 끝(`isg-refresh--end`). */
  end?: boolean;
}

type View = "ready" | "running" | "done" | "delayed" | "failed" | "none";

/** 기본 버튼 글자. 클럽에는 전적이 없어 '갱신'이다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 42장, 와이어프레임). */
const IDLE_LABEL: Record<RenewalType, string> = { player: "전적 갱신", club: "갱신" };

const DONE_TEXT = "갱신했어요";
/** 갱신이 끝난 뒤 버튼의 그림이 체크로 있는 시간. */
const CHECK_MS = 2000;

/**
 * 플레이어 · 클럽 머리의 갱신 버튼과 상태 문구(README RenewalButton). 완료되면 서버 화면을 다시 그린다.
 * 이 화면에서 누른 갱신이 완료되면 '완료'(`data-state="done"`)다: 문구가 '갱신했어요'이고, 버튼은 처음 2초 동안 그림만 체크다.
 * 처음부터 완료로 들어온 화면 · 서버 렌더 때 진행 중이던 갱신의 완료는 '가능'(최근 업데이트)이다. 다시 누르거나 태그가 바뀌면 지운다.
 * 게임에서 찾지 못한 갱신(notFound)도 '실패'다: 이 버튼은 프로필이 있는 화면에만 있어, 없던 일처럼 돌아가면 까닭을 알 수 없다.
 * 화면 낭독기에는 늘 있는 화면 밖 상태 글자가 한 번 알린다(보이는 문구는 알림 자리가 아니라 두 번 읽히지 않는다).
 */
export function RenewalButton({ type, tag, initial, renewedAt: fallback = null, end }: RenewalButtonProps) {
  const router = useRouter();
  const { state, trigger, triggering, triggerFailed, requestCompleted } = useRenewal(type, tag, {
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
          : state.type === "failed" || state.type === "notFound"
            ? "failed"
            : requestCompleted
              ? "done"
              : lastAt
                ? "ready"
                : "none";

  const [checkEnded, setCheckEnded] = useState(false);
  const done = view === "done";
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setCheckEnded(true), CHECK_MS);
    return () => {
      clearTimeout(timer);
      setCheckEnded(false);
    };
  }, [done]);

  const time = lastAt ? `최근 업데이트: ${formatRelativeTime(lastAt)}` : "최근 업데이트 없음";
  const retry = view === "delayed" || view === "failed";

  return (
    <div className={clsx("isg-refresh", end && "isg-refresh--end")} data-state={view}>
      <Button
        variant="primary"
        icon={view === "running" ? LoaderCircle : done && !checkEnded ? Check : RefreshCw}
        busy={view === "running"}
        onClick={trigger}
      >
        {view === "running" ? "갱신 중…" : retry ? "다시 시도" : IDLE_LABEL[type]}
      </Button>
      <div className="isg-refresh__info">
        <p className="isg-refresh__meta" suppressHydrationWarning>
          {retry ? <CircleAlert className="isg-icon isg-icon--sm" aria-hidden="true" /> : null}
          {done ? DONE_TEXT : view === "delayed" ? "갱신이 지연되고 있어요" : view === "failed" ? "갱신하지 못했어요" : time}
        </p>
        {/* 한 줄로 이으면 744 미만에서 이름 칸을 눌러 태그 · 복사 버튼과 겹친다 */}
        {view === "failed" && lastAt ? (
          <p className="isg-refresh__meta" suppressHydrationWarning>
            {time}
          </p>
        ) : null}
      </div>
      <span className="isg-sr" role="status">
        {done ? DONE_TEXT : ""}
      </span>
    </div>
  );
}
