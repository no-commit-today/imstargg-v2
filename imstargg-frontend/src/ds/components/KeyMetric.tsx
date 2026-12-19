import type { ReactNode } from "react";
import clsx from "clsx";
import { TierBadge, type Tier } from "./TierBadge";

const DASH = "–";

/** 색이 이미 있는 화면의 면 띠(`isg-keys`). 칸은 2–4개. */
export function KeyStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={clsx("isg-keys", className)}>{children}</dl>;
}

export type KeyCellProps = {
  label: string;
  /** null 이면 '–'. */
  value: ReactNode | null;
  /** 보조 줄. 1024 이상에서만 보인다(CSS). */
  sub?: string | null;
};

export function KeyCell({ label, value, sub }: KeyCellProps) {
  return (
    <div className="isg-keys__cell">
      <dt className="isg-keys__label">{label}</dt>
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

/** 브롤러 상세(1024 미만) 띠의 첫 칸: TierBadge + 'N점'. */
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
