import { Card, FoldCard, ModeLabel } from "@/ds/components";
import type { ModeWinRatesView } from "../_lib/recentBattles";

function Rows({ view }: { view: ModeWinRatesView }) {
  return (
    <>
      {/* 행 폭은 480 까지: 1024 에서 사이드가 아래로 내려가 카드가 넓어져도 이름과 승률이 벌어지지 않게(보드 `l-moderows`). */}
      <ul className="m-0 grid max-w-480 list-none p-0">
        {view.rows.map((row) => (
          <li key={row.key} className="grid min-h-(--row-h) grid-cols-[minmax(0,1fr)_auto_56px] items-center gap-12">
            <ModeLabel variant="tile" mode={row.modeKey} name={row.name} iconUrl={row.iconUrl} />
            <span className="caption text-ink-3">{row.battles}전투</span>
            <span className="text-right text-(length:--fs-num) leading-(--lh-num) font-extrabold tracking-[-0.02em] tabular-nums">
              {row.winRate}
            </span>
          </li>
        ))}
      </ul>
      {view.rest ? (
        <p className="caption m-0 pt-8 text-ink-3">
          그 외 {view.rest.modes}개 모드 · {view.rest.battles}전투
        </p>
      ) : null}
    </>
  );
}

/**
 * 모드별 승률(보드 데스크탑 사이드 카드 · 모바일 접는 카드 `isg-card--fold`). 두 모양의 마크업이 달라(section · details)
 * 두 벌을 두고 CSS 로 하나를 숨긴다. 줄은 링크가 아니라 조립한 행이다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 26장).
 */
export function ModeWinRates({ view }: { view: ModeWinRatesView }) {
  return (
    <>
      <Card title="모드별 승률" headingLevel={2} className="max-lg:hidden">
        <Rows view={view} />
      </Card>
      <FoldCard title="모드별 승률" headingLevel={2} className="lg:hidden">
        <Rows view={view} />
      </FoldCard>
    </>
  );
}
