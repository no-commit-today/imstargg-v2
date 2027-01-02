import type { Metadata } from "next";
import { buildMetadata, siteJsonLd } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { HomeHero } from "./_components/HomeHero";
import { RotationStrip } from "./_components/RotationStrip";
import { TopBrawlerStrip } from "./_components/TopBrawlerStrip";
import { loadHomePage } from "./_lib/loadHomePage";

export const metadata: Metadata = buildMetadata({
  title: "ImStarGG — 브롤스타즈 전적 검색 · 브롤러 티어 · 통계",
  description:
    "브롤스타즈 전적 검색, 브롤러 티어 · 승률 · 픽률, 이벤트(맵)별 브롤러 통계, 국가별 트로피 랭킹을 한곳에서. 태그 하나로 내 전적을 확인하세요.",
  path: "/",
});

/** 요청 때 그리고 CDN 에 잠깐 둔다(next.config.ts `CDN_ONLY_SOURCES`). */
export const dynamic = "force-dynamic";

// 통합 검색(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절). 이름이든 태그든 /search 가 갈라 준다.
const jsonLd = siteJsonLd(`${routes.search()}?q={search_term_string}`);

/** 홈(보드 Main · HomeMobile): 머리(로고 · 통합 검색) → 지금 진행 중 → 이번 패치 티어 상위. 비었거나 받지 못한 묶음은 두지 않는다. */
export default async function Page() {
  const { rotation, topBrawlers, renderedAt } = await loadHomePage();
  return (
    <>
      <JsonLd data={jsonLd} />
      <SiteHeader menu={null} variant="home" />
      <main className="flex flex-1 flex-col">
        <HomeHero />
        <div className={`${PAGE_CONTENT} flex flex-col gap-24 pt-20 pb-40 md:gap-32 md:pt-32 md:pb-64`}>
          {rotation.length > 0 ? <RotationStrip rotation={rotation} renderedAt={renderedAt} /> : null}
          {topBrawlers.length > 0 ? <TopBrawlerStrip topBrawlers={topBrawlers} /> : null}
        </div>
      </main>
    </>
  );
}
