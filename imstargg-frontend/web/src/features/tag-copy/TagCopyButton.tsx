"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, CircleAlert, Copy } from "lucide-react";

type Copied = "idle" | "done" | "failed";

const ANNOUNCE: Record<Copied, string> = { idle: "", done: "태그를 복사했어요", failed: "태그를 복사하지 못했어요" };

/**
 * 태그 복사 아이콘 버튼(README Button `isg-btn--icon`, 보드 aria "태그 #… 복사"). 토스트 없이 아이콘이 바뀌고
 * 화면 밖 글자가 `aria-live` 로 알린다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). 실패는 CircleAlert(하락 색)다. 2초 뒤 아이콘을 되돌린다.
 */
export function TagCopyButton({ tag }: { tag: string }) {
  // 시도 번호: 가장 나중에 누른 시도의 결과만 보인다(늦게 끝난 앞 시도가 덮지 않는다). 표시마다 번호가 달라 2초를 다시 센다.
  const [shown, setShown] = useState<{ copied: Copied; attempt: number }>({ copied: "idle", attempt: 0 });
  const latest = useRef(0);
  const { copied } = shown;
  useEffect(() => {
    if (shown.copied === "idle") return;
    const timer = setTimeout(() => setShown({ copied: "idle", attempt: shown.attempt }), 2000);
    return () => clearTimeout(timer);
  }, [shown]);

  const copy = async () => {
    const attempt = ++latest.current;
    let result: Copied;
    try {
      await navigator.clipboard.writeText(tag);
      result = "done";
    } catch {
      result = "failed";
    }
    if (attempt === latest.current) setShown({ copied: result, attempt });
  };

  const Icon = copied === "done" ? Check : copied === "failed" ? CircleAlert : Copy;
  return (
    <>
      <button className="isg-btn isg-btn--icon isg-btn--dense" type="button" aria-label={`태그 ${tag} 복사`} onClick={() => void copy()}>
        <Icon className={clsx("isg-icon isg-icon--sm", copied === "failed" && "text-down")} aria-hidden="true" />
      </button>
      <span className="isg-sr" aria-live="polite">
        {ANNOUNCE[copied]}
      </span>
    </>
  );
}
