"use client";

import { useEffect, useState } from "react";
import { formatRelativeTime } from "@/lib/relativeTime";

/**
 * 상대 시간은 서버와 브라우저의 시각이 달라 그대로 그리면 하이드레이션이 어긋난다.
 * 서버 렌더에는 아무것도 그리지 않고 마운트 뒤에만 그린다.
 */
export function StatsLastUpdated({ lastBattleAt }: { lastBattleAt: string }) {
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 하이드레이션 뒤에만 그리려고 마운트를 표시한다
  useEffect(() => setMounted(true), []);

  if (!mounted) return null;
  return (
    <span className="text-sm text-[#5C6271]">
      최근 업데이트: {formatRelativeTime(lastBattleAt)}
    </span>
  );
}
