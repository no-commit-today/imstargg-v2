import type { ReactNode, Ref } from "react";
import { CircleAlert, CircleDashed, Hourglass, type LucideIcon } from "lucide-react";
import { GameImage, Skeleton, TierBadge, type Rarity } from "@/ds/components";
import { UltraCells } from "@/ds/components/UltraCells";
import type { HeroMetrics } from "../_lib/heroView";

/**
 * 머리 지표의 상태. ok 는 지표, loading 은 조건을 바꾼 뒤 받는 중(앞 조건 값을 두지 않는다),
 * 나머지는 티어 · 점수 · 지표 자리를 상태 문구 하나로 대신한다(README BrawlerHero '데이터 부족').
 * loading 의 `now` 는 값을 보이던 머리를 다시 받는 중이다: 덩어리를 300ms 기다리지 않고 바로 보인다(DS 결정 D `design-system/project/components/StateView/README.md`).
 */
export type HeroState =
  | { type: "ok"; metrics: HeroMetrics }
  // banSlot: 고른 구간이 경쟁전이라 받는 동안 밴률 칸 자리를 둔다(값이 와서 칸이 늘면 1024 미만 띠가 2×2 로 바뀌며 아래가 밀린다).
  | { type: "loading"; now: boolean; banSlot: boolean }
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
  /** 이름 제목(h1)을 받는 자리: 머리 지표의 다시 시도가 성공해 단추가 사라지면 화면이 여기로 포커스를 옮긴다. */
  titleRef?: Ref<HTMLHeadingElement>;
};

/**
 * 받는 중 글 줄 자리(지표 값 · 보조 줄 · 점수 줄 · 메타 줄). 덩어리는 높이 16px 블록이라 그대로 두면 그 줄이 줄어든다:
 * 감싼 줄의 줄 높이(1lh)를 그대로 잡고 가운데에 덩어리를 둔다. 값이 와도 줄 높이가 같아 머리가 출렁이지 않는다.
 */
export function LineSkeleton({ width, now }: { width: number; now: boolean }) {
  return (
    <span className="flex h-[1lh] items-center">
      <Skeleton width={width} now={now} />
    </span>
  );
}

/**
 * 브롤러 상세 머리(README BrawlerHero, 보드 BrawlerDesktop · BrawlerMobile `#overview`). 이 화면에서만 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 6절).
 * 1024 이상의 지표 띠(승률 · 픽률)는 머리 안에, 1024 미만의 띠(티어 · 승률 · 픽률)는 화면이 이벤트 셀렉트 아래에 따로 그리고
 * CSS 로 하나를 숨긴다(설계 6절의 예외). 1024 미만에는 티어 면 · 상태 문구가 CSS 로 숨는다.
 */
export function BrawlerHero({ name, rarity, meta, portraitUrl, infoButton, state, titleRef }: BrawlerHeroProps) {
  const metrics = state.type === "ok" ? state.metrics : null;
  const showMetrics = state.type === "ok" || state.type === "loading";
  const now = state.type === "loading" && state.now;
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
              <h1 ref={titleRef} className="isg-hero__name">
                {name}
              </h1>
              {infoButton}
            </div>
            <p className="isg-hero__meta">{meta}</p>
          </div>
        </div>
        {/* 받는 중에도 값일 때와 같은 줄(이름 · 배지 · 점수)을 두어 티어 칸 높이가 그대로다 */}
        {showMetrics ? (
          <div className="isg-hero__tier" aria-busy={metrics ? undefined : true}>
            <p className="isg-hero__tier-label">티어</p>
            {metrics ? (
              <TierBadge tier={metrics.tier} />
            ) : (
              // 1024 이상 머리의 배지(36px) 자리
              <span className="flex h-36 items-center">
                <Skeleton width={36} now={now} />
              </span>
            )}
            <p className="isg-hero__score">{metrics ? <>티어 점수 {metrics.tierScore}</> : <LineSkeleton width={72} now={now} />}</p>
          </div>
        ) : null}
      </div>
      {/* 받는 중에도 보조 줄을 두어 지표 띠 높이와 티어 칸의 맞춤(:has(.isg-keys__sub))이 값일 때와 같다 */}
      {showMetrics ? (
        <dl className="isg-keys max-lg:hidden" aria-busy={metrics ? undefined : true}>
          <div className="isg-keys__cell">
            <dt className="isg-keys__label">승률</dt>
            <dd className="isg-keys__value">{metrics ? metrics.winRate : <LineSkeleton width={64} now={now} />}</dd>
          </div>
          <div className="isg-keys__cell">
            <dt className="isg-keys__label">픽률</dt>
            <dd className="isg-keys__value">{metrics ? metrics.pickRate : <LineSkeleton width={64} now={now} />}</dd>
            <dd className="isg-keys__sub">
              {metrics ? <>스타플레이어 {metrics.starPlayerRate}</> : <LineSkeleton width={96} now={now} />}
            </dd>
          </div>
          {metrics?.banRate || (!metrics && state.type === "loading" && state.banSlot) ? (
            <div className="isg-keys__cell">
              <dt className="isg-keys__label">밴률</dt>
              <dd className="isg-keys__value">{metrics?.banRate ?? <LineSkeleton width={64} now={now} />}</dd>
            </div>
          ) : null}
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
