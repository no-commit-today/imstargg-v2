/*
 * 이용약관 — 표준 항목을 포함한 초안입니다.
 * 법적 효력이 있는 문서이므로, 실제 서비스 운영 형태에 맞게 운영자가 최종
 * 검토·수정한 뒤 공개해야 합니다.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { siteConfig } from "@/lib/site";
import { buildMetadata } from "@/web/seo";
import { SiteHeader } from "@/shell/SiteHeader";
import { TermsToc } from "./_components/TermsToc";

export const metadata: Metadata = buildMetadata({
  title: "이용약관 | ImStarGG",
  description:
    "ImStarGG 서비스 이용에 관한 약관과 면책 사항, 저작권 및 금지 행위 안내입니다.",
  path: "/terms",
});

const LAST_UPDATED = "2026년 6월 17일";
const FAN_CONTENT_POLICY = "https://www.supercell.com/fan-content-policy";

// 보드 TermsDesktop · TermsMobile 의 글자 단계. 1024 에서 바뀌는 쌍은 DS 의 모양별 변수를 쓴다.
/** 쪽 제목: title-2 → title-1(--fs-name). */
const H1 = "font-bold tracking-[-0.02em] text-(length:--fs-name) leading-(--lh-name)";
/** 절 제목: title-section → title-3(--fs-card-title). */
const H2 = "font-bold text-(length:--fs-card-title) leading-(--lh-card-title)";
/** 글 안 링크: ink + 밑줄(보드 l-inlink). */
const INLINK = "text-ink underline";
/** 점 목록(보드 l-bullets): 왼쪽 20 · 항목 사이 4. */
const BULLETS = "isg-prose grid list-disc gap-4 pl-20";

const SECTIONS: readonly { id: string; title: string; body: ReactNode }[] = [
  {
    id: "terms-1",
    title: "서비스 소개",
    body: (
      <p className="isg-prose">
        본 약관은 ImStarGG(이하 “사이트”)가 제공하는 브롤스타즈 통계 조회 서비스의 이용 조건과 절차, 이용자와 사이트의
        권리·의무를 규정합니다. 이용자가 사이트를 이용함으로써 본 약관에 동의한 것으로 간주합니다.
      </p>
    ),
  },
  {
    id: "terms-2",
    title: "서비스의 제공 및 변경",
    body: (
      <p className="isg-prose">
        사이트는 브롤스타즈 공개 API를 기반으로 한 전적·통계·랭킹·이벤트 정보를 제공합니다. 사이트는 서비스의 내용을
        사전 고지 없이 변경하거나 중단할 수 있으며, 무료로 제공되는 서비스의 특성상 운영상·기술상 필요에 따라 일부
        기능이 제한될 수 있습니다.
      </p>
    ),
  },
  {
    id: "terms-3",
    title: "데이터의 정확성과 면책",
    body: (
      <p className="isg-prose">
        사이트가 제공하는 모든 정보는 Supercell의 공개 API에서 수집한 데이터를 가공한 것으로, 게임 데이터 반영 시점이나
        외부 API 상태에 따라 실제 게임 내 정보와 차이가 있을 수 있습니다. 사이트는 정보의 정확성·완전성·적시성을 보장하지
        않으며, 이용자가 본 정보를 신뢰하여 내린 판단과 그 결과에 대해 책임지지 않습니다.
      </p>
    ),
  },
  {
    id: "terms-4",
    title: "저작권 및 팬 콘텐츠 정책",
    body: (
      <p className="isg-prose">
        브롤스타즈(Brawl Stars) 및 관련 명칭, 로고, 캐릭터, 이미지 등 게임 관련 지식재산권은 모두 Supercell에
        귀속됩니다. ImStarGG는 Supercell과 무관한 비공식 팬 사이트이며, Supercell의{" "}
        <a className={INLINK} href={FAN_CONTENT_POLICY} target="_blank" rel="noopener noreferrer">
          팬 콘텐츠 정책
        </a>
        을 준수합니다. 사이트가 직접 제작한 디자인·텍스트·코드에 대한 권리는 사이트 운영자에게 있습니다.
      </p>
    ),
  },
  {
    id: "terms-5",
    title: "금지 행위",
    body: (
      <>
        <p className="isg-prose">이용자는 다음 행위를 해서는 안 됩니다.</p>
        <ul className={BULLETS}>
          <li>자동화된 수단으로 사이트에 과도한 부하를 유발하거나 데이터를 무단으로 대량 수집(크롤링·스크래핑)하는 행위</li>
          <li>사이트의 정상적인 운영을 방해하거나 시스템에 무단으로 접근하려는 행위</li>
          <li>사이트의 콘텐츠를 무단으로 상업적 목적에 이용하는 행위</li>
          <li>관련 법령 또는 본 약관, Supercell의 팬 콘텐츠 정책을 위반하는 행위</li>
        </ul>
      </>
    ),
  },
  {
    id: "terms-6",
    title: "약관의 변경",
    body: (
      <p className="isg-prose">
        본 약관은 필요 시 개정될 수 있으며, 변경된 약관은 본 페이지에 게시함으로써 효력이 발생합니다.
      </p>
    ),
  },
  {
    id: "terms-7",
    title: "문의",
    body: (
      <p className="isg-prose">
        약관 관련 문의:{" "}
        <a className={INLINK} href={`mailto:${siteConfig.email}`}>
          {siteConfig.email}
        </a>
      </p>
    ),
  },
];

const TOC = SECTIONS.map(({ id, title }) => ({ id, title }));

/**
 * 이용약관(보드 TermsDesktop · TermsMobile): h1 + 최종 업데이트 줄, 1024 이상은 왼쪽 목차(200) + 글(최대 720),
 * 미만은 목차 없이 절을 쌓는다. 본문은 개편 전 약관 글 그대로. 광고 없음.
 */
export default function TermsPage() {
  return (
    <>
      <SiteHeader current="none" variant="root" />
      <main className="mx-auto flex w-full flex-1 flex-col gap-24 px-16 pt-24 pb-32 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:gap-32 lg:px-24 lg:pt-32 lg:pb-48">
        <div className="flex flex-col gap-4">
          <h1 className={H1}>이용약관</h1>
          <p className="text-ink-2 text-(length:--fs-small) leading-(--lh-small)">최종 업데이트: {LAST_UPDATED}</p>
        </div>
        <div className="lg:grid lg:grid-cols-[200px_minmax(0,720px)] lg:items-start lg:gap-48">
          <TermsToc items={TOC} />
          <div className="flex flex-col gap-24 lg:gap-32">
            {SECTIONS.map(({ id, title, body }) => (
              <section key={id} className="flex flex-col gap-12" aria-labelledby={id}>
                <h2 id={id} className={H2}>
                  {title}
                </h2>
                {body}
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
