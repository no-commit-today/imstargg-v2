import type { Metadata } from "next";
import { eventApi } from "@/domains/event/api";
import { CACHE_SECONDS } from "@/lib/cache";
import { toBattleEvent, toRotationEvent } from "@/domains/event/model";
import { buildMetadata } from "@/web/seo";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import EventsListPage from "./_components/EventsListPage";
import { SiteHeader } from "@/shell/SiteHeader";

export const metadata: Metadata = buildMetadata({
  title: "이벤트 로테이션 | ImStarGG",
  description:
    "현재 진행 중인 이벤트 로테이션과 맵별 전투 통계, 경쟁전 맵 정보를 확인하세요.",
  path: "/events",
});

export default async function Page() {
  const [rotationDto, rankedDto] = await Promise.all([
    eventApi.rotation({ next: { revalidate: CACHE_SECONDS.SHORT } }),
    eventApi.rankedOrEmpty({ next: { revalidate: CACHE_SECONDS.SHORT } }),
  ]);
  const initialRotation = rotationDto.content.map(toRotationEvent);
  const initialRanked = rankedDto.content.map(toBattleEvent);

  return (
    <>
      <SiteHeader current="events" variant="root" />
      <EventsListPage
        initialRotation={initialRotation}
        initialRanked={initialRanked}
      />
      <div className="mx-auto w-full max-w-7xl px-4 pb-10">
        <AdUnit slot={AD_SLOTS.events} />
      </div>
    </>
  );
}
