import Link from "next/link";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem } from "@/domains/statistics/model";
import { BrawlerAvatar } from "@/components/primitives/BrawlerAvatar";
import ClassIcon from "@/components/primitives/ClassIcon";
import { TierBadge } from "@app/_components/statistics/TierBadge";
import {
  CountCell,
  PercentCell,
} from "@app/_components/statistics/StatsNumberCell";
import type { StatsTier } from "@/domains/statistics/tier";

type Props = {
  rank: number;
  brawler: Brawler;
  stats: BrawlerResultStatsItem | null;
};

function railFor(rank: number, tier: StatsTier | null): string {
  if (tier === null) return "neutral";
  if (rank === 1) return "gold";
  if (rank === 2) return "silver";
  if (rank === 3) return "bronze";
  switch (tier) {
    case "S": return "win";
    case "A":
    case "B": return "neutral";
    case "C":
    case "D":
    default:  return "loss";
  }
}

export function BrawlerStatsRow({ rank, brawler, stats }: Props) {
  const rail = railFor(rank, stats?.tier ?? null);
  return (
    <Link
      href={`/brawlers/${brawler.id}`}
      data-rail={rail}
      className="data-row grid grid-cols-[26px_minmax(0,1fr)_36px_42px_42px_42px_52px] items-center gap-1 text-[13px] sm:grid-cols-[48px_minmax(0,1fr)_56px_72px_72px_72px_96px] sm:gap-2 sm:text-sm"
    >
      <span className="font-bold text-[#5C6271] tabular-nums">{rank}</span>
      <div className="flex min-w-0 items-center gap-1 overflow-hidden sm:gap-2">
        <BrawlerAvatar
          name={brawler.name}
          imageUrl={brawler.portraitImageUrl}
          rarity={brawler.rarity}
          size={36}
          className="shrink-0"
        />
        <span className="shrink-0">
          <ClassIcon role={brawler.role} size={14} />
        </span>
        <span className="truncate font-bold">{brawler.name}</span>
      </div>
      <div><TierBadge tier={stats?.tier ?? null} /></div>
      <PercentCell value={stats?.winRate ?? 0} />
      <PercentCell value={stats?.pickRate ?? 0} />
      <PercentCell value={stats?.starPlayerRate ?? 0} />
      <CountCell value={stats?.battleCount ?? 0} />
    </Link>
  );
}
