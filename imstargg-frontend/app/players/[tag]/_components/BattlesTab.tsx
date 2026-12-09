import type { Battle } from "@/domains/battle/model";
import type { SliceResponse } from "@/lib/http/types";
import { toModeWinRates, toRecentSummary } from "../_lib/recentBattles";
import { BattleList } from "./BattleList";
import { ModeWinRates } from "./ModeWinRates";
import { RecentSummary } from "./RecentSummary";

/**
 * 배틀 탭(보드 PlayerDesktop · PlayerMobile 의 탭 아래). 두 단: 전투 칼럼(요약 카드 · 최근 전투) + 사이드(모드별 승률).
 * 전투 칼럼의 기준 폭 802px(보드 `l-col-battle`)보다 좁으면 사이드가 아래로 내려간다(1024 에서도 아래). 요약 · 모드별 승률은
 * 전투 첫 쪽(최근 25전투)으로 서버가 계산한다. 전투 유형 칩은 백엔드에 유형 인자가 없어 두지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절).
 * 서버가 첫 쪽을 받지 못했으면(null) 요약 · 모드별 승률을 그리지 않고 전투 카드가 실패 상태 + 다시 시도다.
 */
export function BattlesTab({ tag, firstPage }: { tag: string; firstPage: SliceResponse<Battle> | null }) {
  const summary = firstPage && toRecentSummary(firstPage.content, tag);
  const modes = firstPage && toModeWinRates(firstPage.content);
  return (
    <div className="flex flex-wrap items-start gap-16 lg:gap-24">
      <div className="flex min-w-0 flex-[999_1_802px] flex-col gap-16">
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
