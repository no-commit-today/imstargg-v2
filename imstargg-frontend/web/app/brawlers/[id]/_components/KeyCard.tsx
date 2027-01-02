import { KeyCell, KeyTierCell, Skeleton } from "@/ds/components";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { StatsMetaText } from "@/features/stats-meta/StatsMetaLine";
import { HeroStateLine, type HeroState } from "./HeroState";

export type KeyCardProps = {
  state: HeroState;
  /** 고른 구간이 경쟁전이라 받는 동안에도 밴률 칸 자리를 둔다(값이 와서 칸이 늘면 띠가 2×2 로 바뀌며 아래가 밀린다). */
  ranked: boolean;
  lastBattleAt: string | null;
  /** 서버가 그린 시각(ms, ISR). */
  renderedAt: number;
};

/** 지표 카드(README KeyMetric `isg-keycard`): 1024 미만에서 머리 카드 아래에 전투 수 · 최근 업데이트 한 줄과 지표를 모은다. 이상은 CSS 가 숨긴다. */
export function KeyCard({ state, ranked, lastBattleAt, renderedAt }: KeyCardProps) {
  const metrics = state.type === "ok" ? state.metrics : null;
  const now = state.type === "loading" && state.now;
  const value = <Skeleton width={70} now={now} />;

  return (
    <section className="isg-keycard" aria-label="지표">
      {metrics ? (
        <p className="isg-keycard__meta">
          <StatsMetaText battles={metrics.battles} lastBattleAt={lastBattleAt} renderedAt={renderedAt} />
        </p>
      ) : state.type === "loading" ? (
        // 값과 같은 높이의 자리: 받는 동안 아래가 밀리지 않는다
        <p className="isg-keycard__meta" aria-busy="true">
          <Skeleton width={180} now={now} />
        </p>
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
