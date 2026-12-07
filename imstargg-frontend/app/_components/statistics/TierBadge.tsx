import { TIER_COLOR, type StatsTier } from "@/domains/statistics/tier";

const UNGRADED_LABEL = "표본 부족";
const UNGRADED_COLOR = "#5C6271";

export function TierBadge({ tier }: { tier: StatsTier | null }) {
  if (tier === null) {
    return (
      <span
        aria-label={UNGRADED_LABEL}
        title={UNGRADED_LABEL}
        className="tier-badge inline-flex h-7 w-7 items-center justify-center rounded-full border text-xs font-extrabold tabular-nums"
        style={{ borderColor: UNGRADED_COLOR, color: UNGRADED_COLOR }}
      >
        –
      </span>
    );
  }
  const color = TIER_COLOR[tier];
  return (
    <span
      aria-label={`${tier} 티어`}
      className="tier-badge inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-[#14161B] tabular-nums"
      style={{
        backgroundColor: color,
        boxShadow: "0 3px 0 0 rgba(0,0,0,0.35)",
      }}
    >
      {tier}
    </span>
  );
}
