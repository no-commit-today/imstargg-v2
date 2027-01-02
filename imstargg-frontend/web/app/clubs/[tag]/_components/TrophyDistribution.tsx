import { Fragment } from "react";
import { Card } from "@/ds/components";
import type { DistView } from "../_lib/clubView";

/** 필요 트로피 점선 줄(보드 `l-dist__line`): 글자 양옆을 점선이 채운다. */
function RequiredLine({ text }: { text: string }) {
  return (
    <li className="caption flex items-center gap-8 text-ink-3 before:flex-1 before:border-t before:border-dashed before:border-line-control before:content-[''] after:flex-1 after:border-t after:border-dashed after:border-line-control after:content-['']">
      {text}
    </li>
  );
}

/**
 * 트로피 분포 카드(보드 ClubDesktop 7 · ClubMobile 8, DS 에 없는 조립 · 결정 기록 `design-mockups/project/docs/DECISIONS.md` 42장): 줄마다 구간 이름 · 막대 · 인원.
 * 막대는 회색(`ink-2` on `fill`)이고, 필요 트로피는 점선 줄이다(남은 구간보다 낮으면 맨 아래). 줄 폭은 480 까지(사이드가 아래로 내려간 폭에서 카드가
 * 넓어져도 막대가 길어지지 않게).
 */
export function TrophyDistribution({ view, className }: { view: DistView; className?: string }) {
  const { rows, line } = view;
  return (
    <Card title="트로피 분포" headingLevel={2} className={className}>
      <ul className="m-0 grid max-w-480 list-none gap-8 p-0" aria-label="트로피 구간별 멤버 수">
        {rows.map((row, i) => (
          <Fragment key={row.label}>
            {line?.index === i ? <RequiredLine text={line.text} /> : null}
            <li className="grid grid-cols-[64px_minmax(0,1fr)_40px] items-center gap-x-8">
              <span className="caption text-ink-2">{row.label}</span>
              <span className="h-8 overflow-hidden rounded-pill bg-fill" aria-hidden="true">
                <span className="block h-full rounded-pill bg-ink-2" style={{ width: row.width }} />
              </span>
              <span className="data-strong justify-self-end text-right">{row.count}</span>
            </li>
          </Fragment>
        ))}
        {line?.index === rows.length ? <RequiredLine text={line.text} /> : null}
      </ul>
    </Card>
  );
}
