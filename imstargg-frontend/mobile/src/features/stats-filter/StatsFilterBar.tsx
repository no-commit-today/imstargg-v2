import type { ReactNode } from "react";
import { View } from "react-native";
import { formatPatchLabel, type StatsPatch } from "@/domains/statistics/patch";
import { STATS_TIER_RANGES, TIER_RANGE_ICONS, TIER_RANGE_LABELS, type StatsTierRange } from "@/domains/statistics/ranges";
import { FilterBar } from "~/ds/FilterBar";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { sizes } from "~/ds/tokens";

const TIER_RANGES = STATS_TIER_RANGES.map((value) => ({ value, label: TIER_RANGE_LABELS[value], image: TIER_RANGE_ICONS[value] }));

type Props = {
  tierRange: StatsTierRange;
  onTierRangeChange: (next: StatsTierRange) => void;
  /** 받는 중이면 undefined(덩어리), 비었으면 패치 셀렉트가 없다. */
  patches: readonly StatsPatch[] | undefined;
  /** resolvePatchDate 로 읽은 날짜. */
  patchDate: string | null;
  onPatchDateChange: (next: string) => void;
  /** 티어 구간과 패치 사이. */
  children?: ReactNode;
};

/** 통계의 거르기 한 줄: 티어 구간 → (역할) → 패치. */
export function StatsFilterBar({ tierRange, onTierRangeChange, patches, patchDate, onPatchDateChange, children }: Props): ReactNode {
  return (
    <FilterBar>
      <Select label="티어 구간" value={tierRange} options={TIER_RANGES} onValueChange={onTierRangeChange} />
      {children}
      {!patches ? (
        <View aria-busy>
          <Skeleton shape="avatar" width={108} height={sizes["control-h-dense"]} corner={12} />
        </View>
      ) : patches.length > 0 && patchDate !== null ? (
        <Select
          label="패치"
          value={patchDate}
          options={patches.map((patch) => ({ value: patch.patchDate, label: formatPatchLabel(patch.patchDate) }))}
          onValueChange={onPatchDateChange}
        />
      ) : null}
    </FilterBar>
  );
}
