import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { brawlerApi } from "@/domains/brawler/api";
import { eventApi } from "@/domains/event/api";
import { routes } from "@/lib/routes";

/** 요청 때 만들고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 빌드 때 만들면 로테이션이 바뀌어도 옛 목록이 나간다. */
export const dynamic = "force-dynamic";

/**
 * API 가 실패하면 던진다: 고정 주소만 든 사이트맵보다 오류가 낫다(검색엔진은 앞에 받은 것을 두고 다시 온다).
 * lastModified 는 싣지 않는다: 쪽마다 실제로 바뀐 시각을 알 수 없고, 만든 시각을 모두에 적으면 검색엔진이 값을 믿지 않는다.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL;
  const fresh = { cache: "no-store" } as const;

  const [brawlers, rotation, ranked] = await Promise.all([
    brawlerApi.list(fresh),
    eventApi.rotation(fresh),
    eventApi.rankedOrEmpty(fresh),
  ]);
  const brawlerEntries: MetadataRoute.Sitemap = brawlers.content.map((b) => ({
    url: `${base}${routes.brawler(b.id)}`,
    changeFrequency: "weekly",
    priority: 0.5,
  }));
  const eventIds = new Set([...rotation.content.map((r) => r.event.id), ...ranked.content.map((e) => e.id)]);
  const eventEntries: MetadataRoute.Sitemap = [...eventIds].map((id) => ({
    url: `${base}${routes.event(id)}`,
    changeFrequency: "daily",
    priority: 0.5,
  }));

  // 랭킹은 새 주소 셋(옛 /players · /clubs 는 넘기는 주소), 통합 검색은 noindex 라 싣지 않는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절).
  return [
    { url: `${base}${routes.home()}`, changeFrequency: "daily", priority: 1.0 },
    { url: `${base}${routes.rankings()}`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.clubRankings()}`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.brawlerRankings()}`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.brawlers()}`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}${routes.events()}`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}${routes.about()}`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}${routes.terms()}`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}${routes.privacy()}`, changeFrequency: "yearly", priority: 0.3 },
    ...brawlerEntries,
    ...eventEntries,
  ];
}
