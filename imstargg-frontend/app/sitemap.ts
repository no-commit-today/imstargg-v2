import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { brawlerApi } from "@/domains/brawler/api";
import { eventApi } from "@/domains/event/api";
import { CACHE_SECONDS } from "@/lib/cache";
import { routes } from "@/lib/routes";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL;
  const now = new Date();

  let brawlerEntries: MetadataRoute.Sitemap = [];
  try {
    const list = await brawlerApi.list({
      next: { revalidate: CACHE_SECONDS.DAY },
    });
    brawlerEntries = list.content.map((b) => ({
      url: `${base}${routes.brawler(b.id)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    }));
  } catch {
    brawlerEntries = [];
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
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.5,
    }));
  } catch {
    eventEntries = [];
  }

  // 랭킹은 새 주소 셋(옛 /players · /clubs 는 넘기는 주소), 통합 검색은 noindex 라 싣지 않는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절).
  return [
    { url: `${base}${routes.home()}`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${base}${routes.rankings()}`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.clubRankings()}`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.brawlerRankings()}`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}${routes.brawlers()}`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}${routes.events()}`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}${routes.about()}`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}${routes.terms()}`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}${routes.privacy()}`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    ...brawlerEntries,
    ...eventEntries,
  ];
}
