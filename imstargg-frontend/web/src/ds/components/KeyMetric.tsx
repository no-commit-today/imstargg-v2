import type { ReactNode } from "react";
import clsx from "clsx";
import { MetricDescription } from "./MetricDescription";
import { TierBadge, type Tier } from "./TierBadge";

const DASH = "–";

/** 핵심 지표의 면 띠(`isg-keys`, README KeyMetric). 칸은 2–4개. */
export function KeyStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={clsx("isg-keys", className)}>{children}</dl>;
}

export type KeyCellProps = {
  label: string;
  /** null 이면 '–'. 다시 받는 중에는 덩어리(`Skeleton`)를 바로 넣는다: 감싸면 CSS 가 줄 높이를 맞추지 못한다. */
  value: ReactNode | null;
  /** 보조 줄. 744 이상에서만 보인다(지표 카드 안에서는 숨는다, CSS). */
  sub?: ReactNode;
  /** 뜻이 헷갈리는 지표의 설명. 이름 뒤에 물음표가 선다. */
  description?: string;
};

export function KeyCell({ label, value, sub, description }: KeyCellProps) {
  return (
    <div className="isg-keys__cell">
      <dt className="isg-keys__label">
        {label}
        {description ? <MetricDescription metric={label} text={description} /> : null}
      </dt>
      <dd className="isg-keys__value">{value ?? DASH}</dd>
      {sub ? <dd className="isg-keys__sub">{sub}</dd> : null}
    </div>
  );
}

export type KeyTierCellProps = {
  tier: Tier | null;
  /** 점수 숫자 글자("92.4"). '점'은 부품이 붙인다. */
  points?: string | null;
  label?: string;
};

/** 지표 카드(브롤러 상세, 1024 미만) 띠의 첫 칸: TierBadge + 'N점'. */
export function KeyTierCell({ tier, points, label = "티어" }: KeyTierCellProps) {
  return (
    <div className="isg-keys__cell">
      <dt className="isg-keys__label">{label}</dt>
      <dd className="isg-keys__value isg-keys__tier">
        <TierBadge tier={tier} />
        {points ? <span className="isg-keys__score">{points}점</span> : null}
      </dd>
    </div>
  );
}
