import type { ReactNode } from "react";
import { FilterBar, KeyCell, KeyTierCell, Skeleton } from "@/ds/components";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { formatRelativeTime } from "@/lib/time";
import { useNow } from "@/web/useNow";
import { HeroStateLine, type HeroState } from "./HeroState";

/** 전투 수와 최근 업데이트 두 줄. 시각은 StatsMetaLine 처럼 서버가 그린 시각으로 시작해 붙은 뒤 지금 시각으로 바뀐다. */
function KeyCardMeta({ battles, lastBattleAt, renderedAt }: { battles: string; lastBattleAt: string; renderedAt: number }) {
  const now = useNow(renderedAt);
  return (
    <p className="isg-keycard__meta">
      <span>{battles}전투</span>
      <span>최근 업데이트: {formatRelativeTime(lastBattleAt, now)}</span>
    </p>
  );
}

export type KeyCardProps = {
  /** 지표에만 걸리는 이벤트 셀렉트. 통계 준비 중이면 null 이고 첫 줄이 없다. */
  eventSelect: ReactNode;
  state: HeroState;
  /** 고른 구간이 경쟁전이라 받는 동안에도 밴률 칸 자리를 둔다(값이 와서 칸이 늘면 띠가 2×2 로 바뀌며 아래가 밀린다). */
  ranked: boolean;
  lastBattleAt: string | null;
  /** 서버가 그린 시각(ms, ISR). */
  renderedAt: number;
};

/** 지표 카드(README KeyMetric `isg-keycard`): 1024 미만에서 머리 카드 아래에 이벤트 셀렉트 · 전투 수 · 지표를 모은다. 이상은 CSS 가 숨긴다. */
export function KeyCard({ eventSelect, state, ranked, lastBattleAt, renderedAt }: KeyCardProps) {
  const metrics = state.type === "ok" ? state.metrics : null;
  const now = state.type === "loading" && state.now;
  const value = <Skeleton width={70} now={now} />;

  return (
    <section className="isg-keycard" aria-label="지표">
      {eventSelect ? (
        <div className="isg-keycard__top">
          <FilterBar label="지표 거르기" data-shape="mobile">
            {eventSelect}
          </FilterBar>
          {metrics && lastBattleAt ? <KeyCardMeta battles={metrics.battles} lastBattleAt={lastBattleAt} renderedAt={renderedAt} /> : null}
        </div>
      ) : null}
      {state.type === "ok" || state.type === "loading" ? (
        <dl className="isg-keys" aria-busy={metrics ? undefined : true}>
          {metrics ? <KeyTierCell tier={metrics.tier} points={metrics.tierScore} /> : <KeyCell label="티어" value={value} />}
          <KeyCell label="승률" value={metrics ? metrics.winRate : value} />
          <KeyCell label="픽률" description={METRIC_DESCRIPTION.pickRate} value={metrics ? metrics.pickRate : value} />
          {metrics ? (
            metrics.banRate && <KeyCell label="밴률" description={METRIC_DESCRIPTION.banRate} value={metrics.banRate} />
          ) : ranked ? (
            <KeyCell label="밴률" description={METRIC_DESCRIPTION.banRate} value={value} />
          ) : null}
        </dl>
      ) : (
        <HeroStateLine className="isg-keycard__state" state={state} />
      )}
    </section>
  );
}
