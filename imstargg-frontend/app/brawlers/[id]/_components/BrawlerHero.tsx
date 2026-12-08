import type { ReactNode } from "react";
import { CircleAlert, CircleDashed, Hourglass, type LucideIcon } from "lucide-react";
import { GameImage, Skeleton, TierBadge, type Rarity } from "@/ds/components";
import { UltraCells } from "@/ds/components/UltraCells";
import type { HeroMetrics } from "../_lib/heroView";

/**
 * 머리 지표의 상태. ok 는 지표, loading 은 조건을 바꾼 뒤 받는 중(앞 조건 값을 두지 않는다),
 * 나머지는 티어 · 점수 · 지표 자리를 상태 문구 하나로 대신한다(README BrawlerHero '데이터 부족').
 */
export type HeroState =
  | { type: "ok"; metrics: HeroMetrics }
  | { type: "loading" }
  | { type: "insufficient" }
  | { type: "preparing" }
  | { type: "error"; retry: ReactNode };

const STATE_TEXT: Record<"insufficient" | "preparing" | "error", { icon: LucideIcon; text: string }> = {
  insufficient: { icon: CircleDashed, text: "데이터가 부족해요" },
  preparing: { icon: Hourglass, text: "통계를 준비하고 있어요" },
  error: { icon: CircleAlert, text: "통계를 불러오지 못했어요" },
};

export type BrawlerHeroProps = {
  name: string;
  rarity: Rarity | null;
  /** '역할 · 희귀도'. */
  meta: string;
  portraitUrl: string | null;
  /** 이름 옆 정보 버튼(BrawlerInfoTrigger). 정보 문서가 없으면 null. */
  infoButton: ReactNode;
  state: HeroState;
};

function Busy() {
  return <Skeleton width={64} />;
}

/**
 * 브롤러 상세 머리(README BrawlerHero, 보드 BrawlerDesktop · BrawlerMobile `#overview`). 이 화면에서만 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 6절).
 * 1024 이상의 지표 띠(승률 · 픽률)는 머리 안에, 1024 미만의 띠(티어 · 승률 · 픽률)는 화면이 이벤트 셀렉트 아래에 따로 그리고
 * CSS 로 하나를 숨긴다(설계 6절의 예외). 1024 미만에는 티어 면 · 상태 문구가 CSS 로 숨는다.
 */
export function BrawlerHero({ name, rarity, meta, portraitUrl, infoButton, state }: BrawlerHeroProps) {
  const metrics = state.type === "ok" ? state.metrics : null;
  const showMetrics = state.type === "ok" || state.type === "loading";
  const status = state.type === "ok" || state.type === "loading" ? null : STATE_TEXT[state.type];
  const StatusIcon = status?.icon;

  return (
    <section id="overview" className="isg-hero" data-rarity={rarity} aria-label={name}>
      <div className="isg-hero__card">
        <div className="isg-hero__plane">
          <span className="isg-hero__art">
            {rarity === "ultra" ? <UltraCells cols={6} rows={5} /> : null}
            <GameImage src={portraitUrl} alt="" loading="eager" fetchPriority="high" />
          </span>
          <div className="isg-hero__id">
            <div className="isg-hero__title">
              <h1 className="isg-hero__name">{name}</h1>
              {infoButton}
            </div>
            <p className="isg-hero__meta">{meta}</p>
          </div>
        </div>
        {showMetrics ? (
          <div className="isg-hero__tier" aria-busy={metrics ? undefined : true}>
            <p className="isg-hero__tier-label">티어</p>
            {metrics ? <TierBadge tier={metrics.tier} /> : <Skeleton width={36} />}
            {metrics ? <p className="isg-hero__score">티어 점수 {metrics.tierScore}</p> : null}
          </div>
        ) : null}
      </div>
      {showMetrics ? (
        <dl className="isg-keys max-lg:hidden" aria-busy={metrics ? undefined : true}>
          <div className="isg-keys__cell">
            <dt className="isg-keys__label">승률</dt>
            <dd className="isg-keys__value">{metrics ? metrics.winRate : <Busy />}</dd>
          </div>
          <div className="isg-keys__cell">
            <dt className="isg-keys__label">픽률</dt>
            <dd className="isg-keys__value">{metrics ? metrics.pickRate : <Busy />}</dd>
            {metrics ? <dd className="isg-keys__sub">스타플레이어 {metrics.starPlayerRate}</dd> : null}
          </div>
        </dl>
      ) : null}
      {status && StatusIcon ? (
        <div className="isg-hero__state">
          <StatusIcon className="isg-icon" aria-hidden="true" />
          <p>{status.text}</p>
          {state.type === "error" ? state.retry : null}
        </div>
      ) : null}
    </section>
  );
}
