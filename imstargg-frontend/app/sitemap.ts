import type { MetadataRoute } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { env } from "@/lib/env";
import { brawlerApi } from "@/domains/brawler/api";
import { eventApi } from "@/domains/event/api";
import { CACHE_SECONDS } from "@/lib/cache";
import { routes } from "@/lib/routes";

/**
 * 한 시간마다 다시 만든다. 이 설정이 없으면 빌드 때 한 번 만든 정적 파일로 굳어, 로테이션이 바뀌어도 다음 배포까지 그대로였다
 * (2026-12-11 SEO 감사: 지금 로테이션 13개 중 12개가 빠져 있었다). 안의 fetch 의 revalidate 는 이 주소를 다시 만들어 주지 않는다.
 */
export const revalidate = 3600;

/**
 * API 가 실패했을 때: 빌드 중이면 빈 목록으로 넘겨 배포를 지키고, 그 뒤 다시 만들 때는 던져 ISR 이 앞 판을 그대로 두게 한다
 * (삼키면 고정 주소 아홉 개짜리 사이트맵이 한 시간 동안 남는다 — 백엔드는 매일 정해진 업데이트 창에 잠깐 끊긴다).
 */
function emptyOnlyAtBuild(e: unknown): MetadataRoute.Sitemap {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return [];
  throw e;
}

/**
 * lastModified 는 싣지 않는다: 쪽마다 실제로 바뀐 시각을 알 수 없고, 만든 시각을 모두에 적으면 검색엔진이 값을 믿지 않는다.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL;

  let brawlerEntries: MetadataRoute.Sitemap = [];
  try {
    const list = await brawlerApi.list({
      next: { revalidate: CACHE_SECONDS.DAY },
    });
    brawlerEntries = list.content.map((b) => ({
      url: `${base}${routes.brawler(b.id)}`,
      changeFrequency: "weekly",
      priority: 0.5,
    }));
  } catch (e) {
    brawlerEntries = emptyOnlyAtBuild(e);
  }

  let eventEntries: MetadataRoute.Sitemap = [];
  try {
    const [rotation, ranked] = await Promise.all([
      eventApi.rotation({ next: { revalidate: 3600 } }),
      eventApi.rankedOrEmpty({ next: { revalidate: 3600 } }),
    ]);
    const ids = new Set<number>();
    for (const r of rotation.content) ids.add(r.event.id);
    for (const e of ranked.content) ids.add(e.id);
    eventEntries = [...ids].map((id) => ({
      url: `${base}${routes.event(id)}`,
      changeFrequency: "daily",
      priority: 0.5,
    }));
  } catch (e) {
    eventEntries = emptyOnlyAtBuild(e);
  }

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
