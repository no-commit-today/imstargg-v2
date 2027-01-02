"use client";

import type { Battle } from "@/domains/battle/model";
import type { SliceResponse } from "@/lib/http/types";
import { toModeWinRates, toRecentSummary } from "../_lib/recentBattles";
import { usePlayerBattles } from "../_lib/usePlayerBattles";
import { BattleList } from "./BattleList";
import { ModeWinRates } from "./ModeWinRates";
import { RecentSummary } from "./RecentSummary";

/**
 * 배틀 탭(보드 PlayerDesktop · PlayerMobile 의 탭 아래). 두 단: 전투 칼럼(요약 카드 · 최근 전투) + 사이드(모드별 승률).
 * 전투 칼럼의 기준 폭 818px(K/D 열이 있는 1024 이상 격자의 최소 폭 802 + 목록 좌우 여백 16)보다 좁으면 사이드가 아래로 내려간다(1024 에서도 아래). 요약 · 모드별 승률은
 * 전투 목록과 같은 쿼리의 첫 쪽(최근 25전투)으로 센다: 첫 그림은 서버의 첫 쪽이고, 갱신으로 다시 받으면 목록과 함께 바뀐다.
 * 전투 유형 칩은 백엔드에 유형 인자가 없어 두지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절).
 * 서버가 첫 쪽을 받지 못했으면(null) 요약 · 모드별 승률을 그리지 않고 전투 카드가 실패 상태 + 다시 시도다. 다시 시도가 받으면
 * 그 첫 쪽으로 요약 · 모드별 승률을 그린다.
 */
export function BattlesTab({ tag, firstPage }: { tag: string; firstPage: SliceResponse<Battle> | null }) {
  const first = usePlayerBattles(tag, firstPage).data?.pages[0] ?? null;
  const summary = first && toRecentSummary(first.content, tag);
  const modes = first && toModeWinRates(first.content);
  return (
    <div className="flex flex-wrap items-start gap-16 md:gap-24">
      <div className="flex min-w-0 flex-[999_1_818px] flex-col gap-16">
        {summary ? <RecentSummary view={summary} /> : null}
        <BattleList tag={tag} firstPage={firstPage} />
      </div>
      {modes ? (
        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-16" aria-label="최근 전투 요약">
          <ModeWinRates view={modes} />
        </aside>
      ) : null}
    </div>
  );
}
