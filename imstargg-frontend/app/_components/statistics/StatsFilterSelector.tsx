"use client";

import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  STATS_TIER_RANGES,
  TIER_RANGE_LABELS,
  TIER_RANGE_ICONS,
  DEFAULT_TIER_RANGE,
  type StatsTierRange,
} from "@/domains/statistics/ranges";
import {
  formatPatchLabel,
  isRecentPatchDate,
  type StatsPatch,
} from "@/domains/statistics/patch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatsLastUpdated } from "./StatsLastUpdated";

function TierIcon({ tier }: { tier: StatsTierRange }) {
  return (
    <Image
      src={TIER_RANGE_ICONS[tier]}
      alt=""
      width={16}
      height={16}
      unoptimized
      className="h-4 w-4 shrink-0 object-contain"
    />
  );
}

type ViewProps = {
  tier: StatsTierRange;
  patchDate: string;
  patches: StatsPatch[];
  onSelect: (next: { tier: StatsTierRange; patchDate: string }) => void;
};

/**
 * 프레젠테이션 전용 셀렉터 — 내비게이션 훅이 없어 정적(ISR) 페이지의
 * 클라이언트 패널에서 프리렌더 bailout 없이 사용할 수 있다.
 */
export function StatsFilterSelectorView({ tier, patchDate, patches, onSelect }: ViewProps) {
  const current = patches.find((p) => p.patchDate === patchDate);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={tier}
        onValueChange={(v) => onSelect({ tier: v as StatsTierRange, patchDate })}
      >
        <SelectTrigger aria-label="티어 범위 선택" className="w-40 text-sm">
          <SelectValue>
            <span className="inline-flex items-center gap-1.5">
              <TierIcon tier={tier} />
              {TIER_RANGE_LABELS[tier]}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {STATS_TIER_RANGES.map((t) => (
            <SelectItem key={t} value={t}>
              <span className="inline-flex items-center gap-1.5">
                <TierIcon tier={t} />
                {TIER_RANGE_LABELS[t]}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={patchDate} onValueChange={(v) => onSelect({ tier, patchDate: v })}>
        <SelectTrigger aria-label="패치 선택" className="w-36 text-sm">
          <SelectValue>{formatPatchLabel(patchDate)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {patches.map((p) => (
            <SelectItem key={p.patchDate} value={p.patchDate}>
              {formatPatchLabel(p.patchDate)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {current && <StatsLastUpdated lastBattleAt={current.lastBattleAt} />}
    </div>
  );
}

type Props = {
  tier: StatsTierRange;
  patchDate: string;
  patches: StatsPatch[];
};

/** 동적(서버 렌더) 목록 페이지용 — 선택 시 URL 내비게이션으로 서버 재렌더. */
export function StatsFilterSelector({ tier, patchDate, patches }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function handleSelect(next: { tier: StatsTierRange; patchDate: string }) {
    const sp = new URLSearchParams(params);
    if (next.tier === DEFAULT_TIER_RANGE) sp.delete("tier");
    else sp.set("tier", next.tier);
    if (isRecentPatchDate(patches, next.patchDate)) sp.delete("patch");
    else sp.set("patch", next.patchDate);
    sp.delete("date");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <StatsFilterSelectorView
      tier={tier}
      patchDate={patchDate}
      patches={patches}
      onSelect={handleSelect}
    />
  );
}
