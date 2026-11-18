import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eventApi } from "@/api/endpoints/event";
import { CACHE_SECONDS } from "@/config/cache";
import { toBattleEvent } from "@/domain/event/mappers";
import { eventMetadataDescription } from "@/domain/event/metadata";
import { NotFoundError } from "@/api/errors";
import { buildMetadata } from "@/lib/seo";
import { EventContent } from "./_components/EventContent";
import { EventStatsSection } from "./_components/EventStatsSection";
import { AdUnit } from "@/components/ads/AdUnit";
import { AD_SLOTS } from "@/components/ads/slots";

type Params = { params: Promise<{ id: string }> };

export const revalidate = 60;

export async function generateStaticParams() {
  const [rotation, ranked] = await Promise.all([
    eventApi.rotation({ next: { revalidate: CACHE_SECONDS.SEO_REFERENCE } }),
    eventApi.rankedOrEmpty({ next: { revalidate: CACHE_SECONDS.SEO_REFERENCE } }),
  ]);
  const ids = new Set<string>();
  for (const r of rotation.content) ids.add(String(r.event.id));
  for (const e of ranked.content) ids.add(String(e.id));
  return [...ids].map((id) => ({ id }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  try {
    const dto = await eventApi.get(id, { next: { revalidate: CACHE_SECONDS.SHORT } });
    const event = toBattleEvent(dto);
    const modeName = event.mode?.name ?? "이벤트";
    return buildMetadata({
      title: `${event.mapName} (${modeName}) | ImStarGG`,
      description: eventMetadataDescription(event),
      path: `/events/${id}`,
      image: event.mode?.iconImageUrl ?? undefined,
    });
  } catch {
    return buildMetadata({
      title: "이벤트를 찾을 수 없음 | ImStarGG",
      description: "요청하신 이벤트를 찾을 수 없습니다.",
      path: `/events/${id}`,
      noindex: true,
    });
  }
}

export default async function EventPage({ params }: Params) {
  const { id } = await params;
  let dto;
  try {
    dto = await eventApi.get(id, { next: { revalidate: CACHE_SECONDS.SHORT } });
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const event = toBattleEvent(dto);
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-10">
      <EventContent initialEvent={event} />
      <EventStatsSection event={event} />
      <AdUnit slot={AD_SLOTS.eventDetail} className="mt-6" />
    </main>
  );
}
