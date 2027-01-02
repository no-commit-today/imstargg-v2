import clsx from "clsx";

export const TIERS = ["S", "A", "B", "C", "D"] as const;
export type Tier = (typeof TIERS)[number];

export type TierBadgeProps = {
  tier: Tier | null | undefined;
  /** sm: 검색 결과처럼 좁은 곳(20px). lg: 데스크탑 상세 머리(36px). 없으면 24 · 28px(모양을 따른다). */
  size?: "sm" | "lg";
  className?: string;
};

/** 티어 S–D 를 글자 하나로 보이는 배지(README TierBadge). 티어가 없으면 그리지 않는다. */
export function TierBadge({ tier, size, className }: TierBadgeProps) {
  if (!tier) return null;
  return (
    <span
      className={clsx("isg-tier", `isg-tier--${tier.toLowerCase()}`, size && `isg-tier--${size}`, className)}
      role="img"
      aria-label={`티어 ${tier}`}
    >
      {tier}
    </span>
  );
}
