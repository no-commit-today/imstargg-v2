"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

type Copied = "idle" | "done" | "failed";

const ANNOUNCE: Record<Copied, string> = { idle: "", done: "태그를 복사했어요", failed: "태그를 복사하지 못했어요" };

/**
 * 태그 복사 아이콘 버튼(README Button `isg-btn--icon`, 보드 aria "태그 #… 복사"). 토스트 없이 아이콘이 바뀌고
 * 화면 밖 글자가 `aria-live` 로 알린다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). 2초 뒤 아이콘을 되돌린다.
 */
export function TagCopyButton({ tag }: { tag: string }) {
  const [copied, setCopied] = useState<Copied>("idle");
  useEffect(() => {
    if (copied === "idle") return;
    const timer = setTimeout(() => setCopied("idle"), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tag);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  const Icon = copied === "done" ? Check : Copy;
  return (
    <>
      <button className="isg-btn isg-btn--icon" type="button" aria-label={`태그 ${tag} 복사`} onClick={() => void copy()}>
        <Icon className="isg-icon isg-icon--sm" aria-hidden="true" />
      </button>
      <span className="isg-sr" aria-live="polite">
        {ANNOUNCE[copied]}
      </span>
    </>
  );
}
