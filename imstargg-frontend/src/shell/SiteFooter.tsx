import Link from "next/link";
import { routes } from "@/lib/routes";
import { FeedbackButton } from "./FeedbackButton";
import { PAGE_CONTENT } from "./pageContent";

const FAN_CONTENT_POLICY = "https://www.supercell.com/fan-content-policy";
const POLICY_LABEL = "Supercell's Fan Content Policy";

/**
 * 하단 메뉴 칸: 1024 미만 caption · 누르는 상자 44×44 이상(보드 FooterMobile), 이상 small(보드 FooterDesktop).
 * 글자 크기는 DS 의 모양별 변수(--fs-small: caption → small)를 따른다.
 * 1024 미만은 최소 폭 대신 좌우 여백 12 로 상자를 넓힌다: 최소 폭은 짧은 '소개' 뒤만 간격이 벌어졌다(가장 짧은 '소개'도 22 + 24 ≥ 44).
 */
const MENU_ITEM =
  "inline-flex min-h-(--touch-min) items-center px-12 text-ink-2 underline " +
  "text-(length:--fs-small) leading-(--lh-small) lg:min-h-0 lg:px-0";

/**
 * 모든 화면 끝의 하단(보드 FooterDesktop · FooterMobile 을 한 마크업으로). 1024 미만은 고정된 하단 탭이 가리지 않게
 * 탭 바 높이만큼 아래 여백을 하단이 가진다(시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` F16).
 */
export function SiteFooter() {
  return (
    <footer className="bg-surface pt-4 pb-[calc(var(--space-24)_+_var(--tabbar-h)_+_1px_+_env(safe-area-inset-bottom))] text-ink-2 lg:pt-24 lg:pb-32">
      <div className={`${PAGE_CONTENT} flex flex-col gap-8 lg:flex-row lg:flex-wrap lg:items-start lg:justify-between lg:gap-24`}>
        {/* 1024 미만은 칸 여백 12 만큼 줄을 좌우로 당겨 첫 글자를 내용 선에 맞춘다(거터 16 안이라 넘치지 않는다). */}
        <nav className="-mx-12 flex flex-wrap items-center lg:mx-0 lg:gap-x-16 lg:gap-y-16" aria-label="하단 메뉴">
          <Link className={MENU_ITEM} href={routes.about()}>
            소개
          </Link>
          <Link className={MENU_ITEM} href={routes.terms()}>
            이용약관
          </Link>
          <Link className={MENU_ITEM} href={routes.privacy()}>
            개인정보처리방침
          </Link>
          <FeedbackButton className={`${MENU_ITEM} cursor-pointer`}>의견 보내기</FeedbackButton>
        </nav>
        <div className="caption flex flex-col gap-4 text-ink-3 lg:max-w-560">
          <p>ImStarGG는 Supercell과 무관한 비공식 팬 사이트입니다.</p>
          {/* 영문 고지는 한 줄 60자까지(보드 F39). 1024 미만은 정책 링크를 문장 밖 44px 줄로 뺀다(보드 FooterMobile). */}
          <p className="lg:max-w-[60ch]">
            This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell
            is not responsible for it. For more information see{" "}
            <a className="hidden text-ink-2 underline lg:inline" href={FAN_CONTENT_POLICY} target="_blank" rel="noopener noreferrer">
              {POLICY_LABEL}
            </a>
            <span className="lg:hidden">{POLICY_LABEL}</span>.
          </p>
          <a
            className="inline-flex min-h-(--touch-min) items-center self-start text-ink-2 underline lg:hidden"
            href={FAN_CONTENT_POLICY}
            target="_blank"
            rel="noopener noreferrer"
          >
            {POLICY_LABEL}
          </a>
        </div>
      </div>
    </footer>
  );
}
