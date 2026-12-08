import type { Metadata } from "next";
import { SiteHeader } from "@/shell/SiteHeader";
import { buildMetadata } from "@/web/seo";
import { EventsScreen } from "./_components/EventsScreen";
import { loadEventsPage } from "./_lib/loadEventsPage";
import { PAGE_CONTENT } from "@/shell/pageContent";

export const metadata: Metadata = buildMetadata({
  title: "이벤트 로테이션 | ImStarGG",
  description: "현재 진행 중인 이벤트 로테이션과 맵별 전투 통계, 경쟁전 맵 정보를 확인하세요.",
  path: "/events",
});

/** ISR 60초. 가장 이른 종료 시각 뒤 화면이 서버 목록을 다시 받는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const revalidate = 60;

/** 이벤트 목록(보드 MapsDesktop · MapsMobile). 로테이션 · 경쟁전 맵 카드가 첫 HTML 에 들어간다. */
export default async function Page() {
  const data = await loadEventsPage();
  return (
    <>
      <SiteHeader current="events" variant="root" />
      <main className={`${PAGE_CONTENT} flex flex-1 flex-col gap-24 pt-16 pb-32 lg:gap-32 lg:pt-32 lg:pb-48`}>
        <EventsScreen {...data} />
      </main>
    </>
  );
}
