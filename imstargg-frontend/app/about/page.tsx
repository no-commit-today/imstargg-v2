import type { Metadata } from "next";
import { siteConfig } from "@/lib/site";
import { buildMetadata } from "@/web/seo";
import { FeedbackButton } from "@/shell/FeedbackButton";
import { SiteHeader } from "@/shell/SiteHeader";

export const metadata: Metadata = buildMetadata({
  title: "소개 | ImStarGG",
  description:
    "ImStarGG는 브롤스타즈 플레이어·클럽 전적과 브롤러 메타, 이벤트 정보를 제공하는 한국어 통계 사이트입니다.",
  path: "/about",
});

const FAN_CONTENT_POLICY = "https://www.supercell.com/fan-content-policy";

// 보드 AboutDesktop · AboutMobile 의 글자 단계. 1024 에서 바뀌는 쌍은 DS 의 모양별 변수를 쓴다.
/** 쪽 제목: title-2 → title-1(--fs-name). */
const H1 = "font-bold tracking-[-0.02em] text-(length:--fs-name) leading-(--lh-name)";
/** 절 제목: title-section → title-3(--fs-card-title). */
const H2 = "font-bold text-(length:--fs-card-title) leading-(--lh-card-title)";
/** 글 안 링크: ink + 밑줄(보드 l-inlink). */
const INLINK = "text-ink underline";

/** 소개(보드 AboutDesktop · AboutMobile): 머리글 → 면책 안내 → 문의. 기능 목록 · 노하우는 싣지 않는다. 광고 없음. */
export default function AboutPage() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto w-full flex-1 px-16 pt-24 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24 lg:pt-32 lg:pb-48">
        <article className="flex w-full max-w-720 flex-col gap-24 lg:gap-32">
          <h1 className={H1}>소개</h1>
          <div className="flex flex-col gap-12">
            {/* 머리글 한 줄: title-section → title-2 */}
            <p className="title-section lg:text-[20px] lg:leading-[28px] lg:tracking-[-0.02em]">
              다음 판, 조금 더 이기고 싶다면
            </p>
            <p className="isg-prose">
              ImStarGG는 브롤스타즈를 좋아하는 사람이 만든 비공식 팬 사이트예요. 이번 맵에서 잘 나가는 브롤러가
              누군지, 내 최근 25판은 어땠는지, 친구는 어떤 브롤러로 트로피를 올렸는지 태그 하나로 바로 볼 수 있어요.
            </p>
            <p className="isg-prose">
              공략을 외울 필요는 없어요. 숫자는 ImStarGG가 챙길게요. 여러분은 다음 판만 생각하세요.
            </p>
          </div>
          <section className="flex flex-col gap-12" aria-labelledby="about-disclaimer">
            <h2 id="about-disclaimer" className={H2}>
              면책 안내
            </h2>
            <p className="isg-prose">
              ImStarGG는 Supercell과 무관한 비공식 팬 사이트이며, Supercell로부터 제휴·후원·승인을 받지 않았습니다. 본
              사이트의 콘텐츠는 Supercell의{" "}
              <a className={INLINK} href={FAN_CONTENT_POLICY} target="_blank" rel="noopener noreferrer">
                팬 콘텐츠 정책
              </a>
              을 따릅니다. 브롤스타즈(Brawl Stars) 및 관련 명칭·이미지의 모든 권리는 Supercell에 있습니다.
            </p>
            <p className="isg-prose text-ink-2">
              This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and
              Supercell is not responsible for it.
            </p>
          </section>
          <section className="flex flex-col gap-12" aria-labelledby="about-contact">
            <h2 id="about-contact" className={H2}>
              문의
            </h2>
            <p className="isg-prose">
              서비스 관련 문의, 오류 제보, 데이터 정정 요청은 아래 이메일로 보내주세요. 사이트의 “의견 보내기”
              메뉴로도 의견을 보낼 수 있습니다.
            </p>
            <p className="isg-prose">
              이메일:{" "}
              <a className={INLINK} href={`mailto:${siteConfig.email}`}>
                {siteConfig.email}
              </a>
            </p>
            <div>
              <FeedbackButton className="isg-btn isg-btn--secondary">의견 보내기</FeedbackButton>
            </div>
          </section>
        </article>
      </main>
    </>
  );
}
