import type { Metadata } from "next";
import Image from "next/image";
import { CircleQuestionMark } from "lucide-react";
import { buildMetadata, siteJsonLd } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { HeaderSearchField } from "@/features/search/HeaderSearchField";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { SiteHeader } from "@/shell/SiteHeader";
import { PAGE_CONTENT } from "@/shell/pageContent";

export const metadata: Metadata = buildMetadata({
  title: "ImStarGG — 브롤스타즈 전적 검색 · 브롤러 티어 · 통계",
  description:
    "브롤스타즈 전적 검색, 브롤러 티어 · 승률 · 픽률, 이벤트(맵)별 브롤러 통계, 국가별 트로피 랭킹을 한곳에서. 태그 하나로 내 전적을 확인하세요.",
  path: "/",
});

// 통합 검색(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절). 이름이든 태그든 /search 가 갈라 준다.
const jsonLd = siteJsonLd(`${routes.search()}?q={search_term_string}`);

/**
 * 홈(보드 Main · HomeMobile): 헤더 띠를 키운 히어로에 큰 로고, 그 아래 통합 검색 칸 + [검색] 과 '태그 찾는 법' 만 둔다.
 * 설명 문장은 두지 않는다. 데스크탑 헤더는 메뉴만, 1024 미만은 상단 바가 없다(로고가 히어로에 한 번만).
 */
export default function Page() {
  return (
    <>
      <JsonLd data={jsonLd} />
      <SiteHeader current="home" variant="home" />
      <section aria-labelledby="home-title" className="bg-header-bg pt-48 pb-48 lg:pb-64">
        <div className={`${PAGE_CONTENT} flex justify-center`}>
          <Image
            src={siteConfig.logo}
            alt={siteConfig.name}
            width={933}
            height={219}
            unoptimized
            priority
            className="block h-40 w-auto lg:h-56"
          />
        </div>
        <h1 id="home-title" className="isg-sr">
          브롤스타즈 전적 · 브롤러 통계
        </h1>
      </section>
      <main className={`${PAGE_CONTENT} flex-1 pt-24 pb-48 lg:flex lg:justify-center lg:pt-32 lg:pb-64`}>
        <div className="flex w-full flex-col gap-4 lg:max-w-640 lg:self-start">
          <HeaderSearchField variant="home" />
          <TagGuideDialog
            trigger={
              // 글자 버튼의 안쪽 여백만큼 당겨 검색 칸 시작선에 맞춘다(보드).
              <button className="isg-btn isg-btn--text -ml-12 self-start" type="button">
                <CircleQuestionMark className="isg-icon" aria-hidden="true" />
                태그 찾는 법
              </button>
            }
          />
        </div>
      </main>
    </>
  );
}
