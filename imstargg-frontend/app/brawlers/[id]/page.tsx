import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { brawlerApi } from "@/domains/brawler/api";
import { statisticsApi } from "@/domains/statistics/api";
import { CACHE_SECONDS } from "@/lib/cache";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { RARITY_LABEL_KO, ROLE_LABEL_KO } from "@/domains/brawler/labels";
import {
  DEFAULT_TIER_RANGE,
  DEFAULT_TROPHY_RANGE,
} from "@/domains/statistics/ranges";
import {
  toEnemyResultStatsItem,
  toItemOwnership,
  toPairResultStatsItem,
  toTrioResultStatsItem,
} from "@/domains/statistics/model";
import { resolvePatchDate } from "@/domains/statistics/patch";
import { NotFoundError } from "@/lib/http/errors";
import type { BrawlerStatsInitial } from "@/domains/statistics/queries";
import { buildMetadata } from "@/web/seo";
import { loadStatsPatches } from "@app/_lib/loadStatsPatches";
import { BrawlerContent } from "./_components/BrawlerContent";
import { loadBrawlerInfo } from "./_lib/loadBrawlerInfo";
import { BrawlerStatsPanel } from "./_components/BrawlerStatsPanel";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { SiteHeader } from "@/shell/SiteHeader";

type Params = { params: Promise<{ id: string }> };

export const revalidate = 60;

export async function generateStaticParams() {
  const list = await brawlerApi.list({ next: { revalidate: CACHE_SECONDS.DAY } });
  return list.content.map((b) => ({ id: String(b.id) }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  try {
    const dto = await brawlerApi.get(id, { next: { revalidate: CACHE_SECONDS.HOUR } });
    const detail = toBrawlerWithItems(dto);
    const { brawler, items } = detail;
    const role = ROLE_LABEL_KO[brawler.role];
    const rarity = RARITY_LABEL_KO[brawler.rarity];
    const hcCount = items.hyperCharge ? 1 : 0;
    return buildMetadata({
      title: `${brawler.name} | ImStarGG`,
      description: `${brawler.name} — ${role} · ${rarity} · 가젯 ${items.gadgets.length} · 스타파워 ${items.starPowers.length} · 기어 ${items.gears.length} · 하이퍼차지 ${hcCount}.`,
      path: `/brawlers/${id}`,
      image: brawler.portraitImageUrl ?? undefined,
    });
  } catch {
    return buildMetadata({
      title: "브롤러를 찾을 수 없음 | ImStarGG",
      description: "요청하신 브롤러를 찾을 수 없습니다.",
      path: `/brawlers/${id}`,
      noindex: true,
    });
  }
}

export default async function BrawlerPage({ params }: Params) {
  const { id } = await params;
  let detail;
  try {
    const dto = await brawlerApi.get(id, {
      next: { revalidate: CACHE_SECONDS.HOUR },
    });
    detail = toBrawlerWithItems(dto);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }

  const opts = { next: { revalidate: CACHE_SECONDS.SHORT } };
  const [ownershipDto, patches, info] = await Promise.all([
    statisticsApi.itemOwnership(
      { brawlerId: detail.brawler.id, trophyRange: DEFAULT_TROPHY_RANGE },
      opts,
    ),
    loadStatsPatches(),
    loadBrawlerInfo(detail.brawler.id),
  ]);
  // 정적 페이지라 주소를 읽지 않는다 — 가장 최근 패치의 통계를 미리 받는다. 목록이 비면 null.
  const patchDate = resolvePatchDate(patches, null);
  const initialStats = patchDate
    ? await loadInitialStats(detail.brawler.id, patchDate)
    : null;

  return (
    <>
    <SiteHeader current="brawlers" variant="sub" title={detail.brawler.name} />
    <main className="mx-auto w-full max-w-6xl px-4 pb-10">
      <BrawlerContent
        initialDetail={detail}
        initialOwnership={toItemOwnership(ownershipDto)}
        info={info}
      />
      <BrawlerStatsPanel
        brawlerId={detail.brawler.id}
        patches={patches}
        initial={initialStats}
      />
      <AdUnit slot={AD_SLOTS.brawlerDetail} className="mt-6" />
    </main>
    </>
  );
}

/** 못 받으면 null — 화면이 마운트 뒤에 다시 요청하고, 그것도 실패하면 준비 안내를 보인다. */
async function loadInitialStats(
  brawlerId: number,
  patchDate: string,
): Promise<BrawlerStatsInitial | null> {
  const params = { brawlerId, tierRange: DEFAULT_TIER_RANGE, patchDate };
  const opts = { next: { revalidate: CACHE_SECONDS.SHORT } };
  // 조회 실패만 null 로 바꾼다. 매퍼는 catch 밖에서 불러 프로그래밍 오류를 감추지 않는다.
  const dtos = await Promise.all([
    statisticsApi.pairResult(params, opts),
    statisticsApi.trioResult(params, opts),
    statisticsApi.enemyResult(params, opts),
  ]).catch((e) => {
    unstable_rethrow(e);
    return null;
  });
  if (!dtos) return null;
  const [pairDto, trioDto, enemyDto] = dtos;
  return {
    pair: pairDto.content.map(toPairResultStatsItem),
    trio: trioDto.content.map(toTrioResultStatsItem),
    enemy: enemyDto.content.map(toEnemyResultStatsItem),
  };
}
