import type { Metadata } from "next";
import { PageHead } from "@/ds/components";
import { SiteHeader } from "@/shell/SiteHeader";
import { routes } from "@/lib/routes";
import { breadcrumbJsonLd, buildMetadata } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { EventsScreen } from "./_components/EventsScreen";
import { loadEventsPage } from "./_lib/loadEventsPage";
import { PAGE_CONTENT } from "@/shell/pageContent";

export const metadata: Metadata = buildMetadata({
  title: "브롤스타즈 이벤트 로테이션 · 맵별 추천 브롤러 | ImStarGG",
  description: "지금 진행 중인 브롤스타즈 이벤트(맵) 로테이션과 경쟁전 맵, 맵별 브롤러 티어 · 승률 · 픽률을 확인하세요.",
  path: routes.events(),
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). 가장 이른 종료 시각 뒤 화면이 서버 목록을 다시 받는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const dynamic = "force-dynamic";

/**
 * 이벤트 목록(보드 MapsDesktop · MapsMobile). 로테이션 · 경쟁전 맵 카드가 첫 HTML 에 들어간다.
 * 머리의 띠가 화면 폭을 다 쓰므로 본문(`main`)이 아니라 그 안의 묶음이 내용 폭을 갖는다.
 */
export default async function Page() {
  const data = await loadEventsPage();
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "이벤트", path: routes.events() }])} />
      <SiteHeader menu="events" />
      <main className="flex flex-1 flex-col">
        <PageHead
          title="이벤트"
          desc="맵을 누르면 그 맵에서 강한 브롤러를 볼 수 있어요"
          art={[{ src: "/assets/treasure_map_pin.webp", height: 106 }]}
        />
        <div className={`${PAGE_CONTENT} pt-20 pb-32 md:pb-48`}>
          <EventsScreen {...data} />
        </div>
      </main>
    </>
  );
}
