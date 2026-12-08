import type { Metadata } from "next";
import { SiteHeader } from "@/shell/SiteHeader";
import { buildMetadata } from "@/web/seo";
import { EventsScreen } from "./_components/EventsScreen";
import { loadEventsPage } from "./_lib/loadEventsPage";

export const metadata: Metadata = buildMetadata({
  title: "이벤트 로테이션 | ImStarGG",
  description: "현재 진행 중인 이벤트 로테이션과 맵별 전투 통계, 경쟁전 맵 정보를 확인하세요.",
  path: "/events",
});

/** ISR 60초. 가장 이른 종료 시각 뒤 화면이 서버 목록을 다시 받는다(설계 5절). */
export const revalidate = 60;

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데(l-main-mobile), 1024 이상 거터 24 · 최대 1280(l-main-desktop). */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/** 이벤트 목록(보드 MapsDesktop · MapsMobile). 로테이션 · 경쟁전 맵 카드가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadEventsPage();
  return (
    <>
      <SiteHeader current="events" variant="root" />
      <main className={`${CONTENT} flex flex-1 flex-col gap-24 pt-16 pb-32 lg:gap-32 lg:pt-32 lg:pb-48`}>
        <EventsScreen {...data} />
      </main>
    </>
  );
}
