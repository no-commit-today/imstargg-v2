import type { ReactNode, Ref } from "react";
import { FilterBar, GameImage, KeyCell, Skeleton, TierBadge, type Rarity } from "@/ds/components";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { HeroStateLine, type HeroState } from "./HeroState";

export type BrawlerHeroProps = {
  name: string;
  rarity: Rarity | null;
  /** '역할 · 희귀도'. */
  meta: string;
  portraitUrl: string | null;
  /** 이름 옆 정보 버튼(BrawlerInfoTrigger). 정보 문서가 없으면 null. */
  infoButton: ReactNode;
  /** 지표에만 걸리는 이벤트 셀렉트. 통계 준비 중이면 고를 이벤트가 없어 null. */
  eventSelect: ReactNode;
  state: HeroState;
  /** 고른 구간이 경쟁전이라 밴률까지 지표가 셋이다. */
  ranked: boolean;
  /** 이름 제목(h1)을 받는 자리: 머리 지표의 다시 시도가 성공해 단추가 사라지면 화면이 여기로 포커스를 옮긴다. */
  titleRef?: Ref<HTMLHeadingElement>;
};

/**
 * 브롤러 상세 머리(README BrawlerHero, 보드 BrawlerDesktop · BrawlerMobile `#overview`). 이 화면에서만 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 6절).
 * 이벤트 셀렉트 · 티어 · 지표 띠 · 상태는 1024 이상에서만 보인다. 미만은 카드 아래의 지표 카드(KeyCard)가 맡고, 두 폭의 DOM 은 따로다(CSS 가 하나를 고른다).
 */
export function BrawlerHero({ name, rarity, meta, portraitUrl, infoButton, eventSelect, state, ranked, titleRef }: BrawlerHeroProps) {
  const metrics = state.type === "ok" ? state.metrics : null;
  const now = state.type === "loading" && state.now;
  // 덩어리는 값과 같은 폭이다(README): 다르면 바로 앞의 셀렉트가 흔들린다. 경쟁전 구간의 숫자는 1024~1199 에서 작다.
  const value = <Skeleton now={now} className={ranked ? "w-70 min-[75rem]:w-102" : "w-102"} />;

  return (
    <section id="overview" className="isg-hero" data-rarity={rarity} aria-label={name}>
      <div className="isg-hero__card">
        <div className="isg-hero__plane">
          <span className="isg-hero__art">
            {rarity === "ultra" ? <span className="isg-ultra" aria-hidden="true" /> : null}
            <GameImage src={portraitUrl} alt="" loading="eager" fetchPriority="high" />
          </span>
          <div className="isg-hero__id">
            <div className="isg-hero__title">
              <h1 ref={titleRef} className="isg-hero__name">
                {name}
              </h1>
              {infoButton}
            </div>
            <p className="isg-hero__meta">{meta}</p>
          </div>
        </div>
        {state.type === "ok" || state.type === "loading" ? (
          <div className="isg-hero__tier" aria-busy={metrics ? undefined : true}>
            <p className="isg-hero__tier-label">티어</p>
            {metrics ? <TierBadge tier={metrics.tier} /> : <Skeleton width={36} now={now} />}
            <p className="isg-hero__score">{metrics ? <>티어 점수 {metrics.tierScore}</> : <Skeleton width={62} now={now} />}</p>
          </div>
        ) : null}
      </div>
      {eventSelect ? (
        <FilterBar className="isg-hero__event" label="지표 거르기">
          {eventSelect}
        </FilterBar>
      ) : null}
      {state.type === "ok" || state.type === "loading" ? (
        <dl className="isg-keys" aria-busy={metrics ? undefined : true}>
          <KeyCell label="승률" value={metrics ? metrics.winRate : value} />
          <KeyCell
            label="픽률"
            description={METRIC_DESCRIPTION.pickRate}
            value={metrics ? metrics.pickRate : value}
            sub={metrics ? `스타플레이어 ${metrics.starPlayerRate}` : <Skeleton width={108} now={now} />}
          />
          {metrics ? (
            metrics.banRate && <KeyCell label="밴률" description={METRIC_DESCRIPTION.banRate} value={metrics.banRate} />
          ) : ranked ? (
            <KeyCell label="밴률" description={METRIC_DESCRIPTION.banRate} value={value} />
          ) : null}
        </dl>
      ) : (
        <HeroStateLine className="isg-hero__state" state={state} keys={ranked ? 3 : undefined} />
      )}
    </section>
  );
}
