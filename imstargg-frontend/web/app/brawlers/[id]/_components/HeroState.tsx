import type { ReactNode } from "react";
import { CircleAlert, CircleDashed, Hourglass, type LucideIcon } from "lucide-react";
import type { HeroMetrics } from "../_lib/heroView";

/**
 * 머리 지표의 상태. ok 는 지표, loading 은 조건을 바꾼 뒤 받는 중(앞 조건 값을 두지 않는다),
 * 나머지는 티어 · 점수 · 지표 자리를 상태 한 줄로 대신한다(README BrawlerHero · KeyMetric).
 * loading 의 `now` 는 값을 보이던 머리를 다시 받는 중이다: 덩어리를 300ms 기다리지 않고 바로 보인다(DS 결정 D `design-system/project/components/StateView/README.md`).
 */
export type HeroState =
  | { type: "ok"; metrics: HeroMetrics }
  | { type: "loading"; now: boolean }
  | { type: "insufficient" }
  | { type: "preparing" }
  | { type: "error"; retry: ReactNode };

type LineState = Exclude<HeroState, { type: "ok" | "loading" }>;

const LINE: Record<LineState["type"], { icon: LucideIcon; text: string }> = {
  insufficient: { icon: CircleDashed, text: "데이터가 부족해요" },
  preparing: { icon: Hourglass, text: "통계를 준비하고 있어요" },
  error: { icon: CircleAlert, text: "통계를 불러오지 못했어요" },
};

/** 지표 자리의 상태 한 줄. 머리(1024 이상)와 지표 카드(미만)가 자리 클래스만 달리해 함께 쓴다. `keys` 는 그 자리에 서던 지표의 수. */
export function HeroStateLine({ state, className, keys }: { state: LineState; className: string; keys?: number }) {
  const { icon: Icon, text } = LINE[state.type];
  return (
    <div className={className} data-keys={keys}>
      <Icon className="isg-icon" aria-hidden="true" />
      <p role="status">{text}</p>
      {state.type === "error" ? state.retry : null}
    </div>
  );
}
