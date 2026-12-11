import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { breadcrumbJsonLd, buildMetadata } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { EventScreen } from "./_components/EventScreen";
import { eventMetadataDescription, eventMetadataTitle, isEventNoindex } from "./_lib/eventMetadata";
import { loadEventPage } from "./_lib/loadEventPage";
import { PAGE_CONTENT } from "@/shell/pageContent";

type Params = { params: Promise<{ id: string }> };

/**
 * ISR 60초, 첫 요청 때 만든다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): 빌드는 상세 쪽을 미리 그리지 않아 운영 API 를 몰아 부르지 않는다.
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
  // 쪽과 같은 로더 · 같은 주소 · 같은 캐시 옵션이라 요청은 한 번씩만 간다(Next fetch 메모). 설명 · 색인 여부에 통계가 필요하다.
  const data = await loadEventPage(id);
  if (!data) {
    return buildMetadata({ title: "이벤트를 찾을 수 없어요 | ImStarGG", description: "없는 이벤트예요.", path, noindex: true });
  }
  const { event, stats } = data;
  return buildMetadata({
    title: eventMetadataTitle(event, stats),
    description: eventMetadataDescription(event, stats),
    path,
    image: event.mapImageUrl ?? event.mode?.iconImageUrl ?? undefined,
    noindex: isEventNoindex(data),
  });
}

/** 이벤트 상세(보드 MapDesktop · MapMobile). 기본 조건의 표가 첫 요청 뒤 HTML 에 들어간다. */
export default async function Page({ params }: Params) {
  const { id } = await params;
  const data = await loadEventPage(id);
  if (!data) notFound();
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "이벤트", path: routes.events() },
          { name: data.event.mapName, path: routes.event(id) },
        ])}
      />
      <SiteHeader current="events" variant="sub" title={data.event.mapName} />
      <main className={`${PAGE_CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-24 lg:pb-48`}>
        <EventScreen {...data} />
      </main>
    </>
  );
}
