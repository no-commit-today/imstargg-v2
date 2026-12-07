import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { brawlerApi } from "@/domains/brawler/api";
import { statisticsApi } from "@/domains/statistics/api";
import { CACHE_SECONDS } from "@/lib/cache";
import { toBrawler } from "@/domains/brawler/model";
import { toBrawlerResultStatistics } from "@/domains/statistics/model";
import { parseTierRange, TIER_RANGE_LABELS } from "@/domains/statistics/ranges";
import { resolvePatchDate } from "@/domains/statistics/patch";
import { sortByName } from "@/domains/brawler/filters";
import { buildMetadata } from "@/web/seo";
import { loadStatsPatches } from "@app/_lib/loadStatsPatches";
import { StatsFilterSelector } from "@app/_components/statistics/StatsFilterSelector";
import { StatsPreparing } from "@app/_components/statistics/StatsPreparing";
import { BrawlerStatsTable } from "./_components/BrawlerStatsTable";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { SiteHeader } from "@/shell/SiteHeader";

export const metadata: Metadata = buildMetadata({
  title: "브롤러 메타 | ImStarGG",
  description: "브롤스타즈 브롤러 메타 — 티어, 승률, 픽률을 한눈에.",
  path: "/brawlers",
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const tierRange = parseTierRange(sp.tier);

  const [brawlersList, patches] = await Promise.all([
    brawlerApi.list({ next: { revalidate: CACHE_SECONDS.HOUR } }),
    loadStatsPatches(),
  ]);

  const patchDate = resolvePatchDate(patches, (Array.isArray(sp.patch) ? sp.patch[0] : sp.patch));
  const statsDto = patchDate
    ? await statisticsApi
        .brawlerResult({ tierRange, patchDate }, { next: { revalidate: CACHE_SECONDS.SHORT } })
        .catch((e) => {
          unstable_rethrow(e);
          return null;
        })
    : null;

  const stats = statsDto ? toBrawlerResultStatistics(statsDto) : null;
  const brawlers = sortByName(brawlersList.content.map(toBrawler));
  const statsById = new Map(
    (stats?.items ?? []).filter((s) => s.brawler).map((s) => [s.brawler!.id, s]),
  );
  const rows = brawlers.map((b) => ({ brawler: b, stats: statsById.get(b.id) ?? null }));

  return (
    <>
    <SiteHeader current="brawlers" variant="root" />
    <main className="mx-auto w-full max-w-7xl px-4 py-6 space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl tracking-[0.02em]">브롤러 메타</h1>
          <p className="mt-1 text-sm text-[#5C6271]">
            <span className="font-bold text-[#14161B]">{TIER_RANGE_LABELS[tierRange]}</span> 메타
          </p>
        </div>
        {patchDate && <StatsFilterSelector tier={tierRange} patchDate={patchDate} patches={patches} />}
      </header>
      {stats ? (
        <BrawlerStatsTable rows={rows} totalBattleCount={stats.totalBattleCount} />
      ) : (
        <StatsPreparing />
      )}
      <AdUnit slot={AD_SLOTS.brawlerMeta} className="mt-5" />
    </main>
    </>
  );
}
