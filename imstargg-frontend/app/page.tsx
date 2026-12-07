import type { Metadata } from "next";
import Image from "next/image";
import { CircleQuestionMark } from "lucide-react";
import { buildMetadata } from "@/web/seo";
import { env } from "@/lib/env";
import { siteConfig } from "@/lib/site";
import { HeaderSearchField } from "@/features/search/HeaderSearchField";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { SiteHeader } from "@/shell/SiteHeader";

export const metadata: Metadata = buildMetadata({
  title: "ImStarGG — 브롤스타즈 전적 · 통계 · 메타 검색",
  description:
    "브롤스타즈 전적 검색, 브롤러 메타 티어, 글로벌·국가별 트로피 랭킹, 이벤트 로테이션 통계까지. 한국어 브롤스타즈 통계 사이트.",
  path: "/",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "ImStarGG",
  url: env.NEXT_PUBLIC_SITE_URL,
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      // routes.player encodes "#" → "%23"; SearchAction expects user to type the
      // tag body without "#", so we prepend the encoded "#" in the template.
      urlTemplate: `${env.NEXT_PUBLIC_SITE_URL}/players/%23{search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  },
};

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데(layout.css l-main-mobile), 1024 이상 거터 24 · 최대 1280(l-main-desktop). */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/**
 * 홈(보드 Main · HomeMobile): 헤더 띠를 키운 히어로에 큰 로고, 그 아래 통합 검색 칸 + [검색] 과 '태그 찾는 법' 만 둔다.
 * 설명 문장은 두지 않는다. 데스크탑 헤더는 메뉴만, 1024 미만은 상단 바가 없다(로고가 히어로에 한 번만).
 */
export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader current="home" variant="home" />
      <section aria-labelledby="home-title" className="bg-header-bg pt-48 pb-48 lg:pb-64">
        <div className={`${CONTENT} flex justify-center`}>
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
      <main className={`${CONTENT} flex-1 pt-24 pb-48 lg:flex lg:justify-center lg:pt-32 lg:pb-64`}>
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
