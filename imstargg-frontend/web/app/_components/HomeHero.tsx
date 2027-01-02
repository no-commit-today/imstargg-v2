import Image from "next/image";
import { GameImage } from "@/ds/components";
import { HeaderSearchField } from "@/features/search/HeaderSearchField";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { siteConfig } from "@/lib/site";

/**
 * 홈의 머리(DS README HomeHero): 로고 · 한 줄 제목 · 통합 검색 · '태그 찾는 법', 양옆에 팬 키트 전신 그림.
 * 그림 둘과 로고는 모든 폭에서 첫 화면에 있고 1024 이상에서는 그림이 가장 큰 그림(LCP)이라 셋 다 먼저 받는다.
 */
export function HomeHero() {
  return (
    <section className="isg-home" aria-labelledby="home-title">
      <GameImage
        className="isg-home__art isg-home__art--left"
        src="/assets/shelly_default.webp"
        alt=""
        width={332}
        height={720}
        loading="eager"
        fetchPriority="high"
      />
      <GameImage
        className="isg-home__art isg-home__art--right"
        src="/assets/spike_default.webp"
        alt=""
        width={618}
        height={560}
        loading="eager"
        fetchPriority="high"
      />
      <div className="isg-home__in">
        <Image
          className="isg-home__logo"
          src={siteConfig.logo}
          alt={siteConfig.name}
          width={933}
          height={219}
          unoptimized
          priority
          fetchPriority="high"
        />
        <h1 id="home-title" className="isg-home__say">
          브롤스타즈 전적 · 브롤러 통계
        </h1>
        <div className="isg-home__box">
          <HeaderSearchField variant="home" />
          <div className="isg-home__guide">
            <TagGuideDialog />
          </div>
        </div>
      </div>
    </section>
  );
}
