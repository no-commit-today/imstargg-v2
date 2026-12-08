import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eventApi } from "@/domains/event/api";
import { eventMetadataDescription } from "@/domains/event/metadata";
import { toBattleEvent } from "@/domains/event/model";
import { CACHE_SECONDS } from "@/lib/cache";
import { isNotFound } from "@/lib/http/errors";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { buildMetadata } from "@/web/seo";
import { EventScreen } from "./_components/EventScreen";
import { loadEventPage } from "./_lib/loadEventPage";

type Params = { params: Promise<{ id: string }> };

/**
 * ISR 60초, 첫 요청 때 만든다(설계 5절): 빌드는 상세 쪽을 미리 그리지 않아 운영 API 를 몰아 부르지 않는다.
 * 주소의 조건(tier · patch)은 서버에서 읽지 않고 클라이언트가 읽는다.
 * loading.tsx 를 두지 않는다: 두면 스트리밍이 먼저 200 을 보내 없는 이벤트가 soft 404 가 된다(Task 18 결정).
 */
export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const path = routes.event(id);
  const missing = () =>
    buildMetadata({ title: "이벤트를 찾을 수 없어요 | ImStarGG", description: "없는 이벤트예요.", path, noindex: true });
  if (!/^\d+$/.test(id)) return missing();
  try {
    // 페이지 로더와 같은 주소 · 같은 캐시 옵션이라 한 번만 부른다.
    const event = toBattleEvent(await eventApi.get(id, { next: { revalidate: CACHE_SECONDS.HOUR } }));
    return buildMetadata({
      title: `${event.mapName} (${event.mode?.name ?? "이벤트"}) | ImStarGG`,
      description: eventMetadataDescription(event),
      path,
      image: event.mapImageUrl ?? event.mode?.iconImageUrl ?? undefined,
    });
  } catch (e) {
    if (isNotFound(e)) return missing();
    throw e;
  }
}

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데, 1024 이상 거터 24 · 최대 1280. */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/** 이벤트 상세(보드 MapDesktop · MapMobile). 기본 조건의 표가 첫 요청 뒤 HTML 에 들어간다. */
export default async function Page({ params }: Params) {
  const { id } = await params;
  const data = await loadEventPage(id);
  if (!data) notFound();
  return (
    <>
      <SiteHeader current="events" variant="sub" title={data.event.mapName} />
      <main className={`${CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-24 lg:pb-48`}>
        <EventScreen {...data} />
      </main>
    </>
  );
}
