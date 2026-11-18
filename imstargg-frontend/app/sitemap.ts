import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { brawlerApi } from "@/api/endpoints/brawler";
import { eventApi } from "@/api/endpoints/event";
import { CACHE_SECONDS } from "@/config/cache";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL;
  const now = new Date();

  let brawlerEntries: MetadataRoute.Sitemap = [];
  try {
    const list = await brawlerApi.list({
      next: { revalidate: CACHE_SECONDS.SEO_REFERENCE },
    });
    brawlerEntries = list.content.map((b) => ({
      url: `${base}/brawlers/${b.id}`,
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
      url: `${base}/events/${id}`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.5,
    }));
  } catch {
    eventEntries = [];
  }

  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${base}/players`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/clubs`, lastModified: now, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/brawlers`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/events`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    ...brawlerEntries,
    ...eventEntries,
  ];
}
