import Image from "next/image";
import Link from "next/link";
import clsx from "clsx";
import { Search } from "lucide-react";
import { LinkPending } from "@/ds/components";
import { HeaderSearchField } from "@/features/search/HeaderSearchField";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { BackButton } from "./BackButton";

export type HeaderMenu = "brawlers" | "events" | "ranking";
/** 1024 미만 상단 바(보드 TopBarMobile mode): 첫 화면 · 하위 화면 · 검색 화면. */
export type MobileBar = "root" | "sub" | "search";

export interface AppHeaderProps {
  /** 데스크탑 메뉴의 지금 칸(`aria-current="page"`). 없으면 켜진 칸이 없다. */
  current: HeaderMenu | null;
  /** 1024 미만 상단 바. null 이면 상단 바를 두지 않는다(홈: 히어로에 로고 · 검색 칸이 있다). */
  mobile: MobileBar | null;
  /** 홈의 데스크탑 막대: 로고 · 검색 칸을 빼고 메뉴만 둔다(보드 HeaderDesktop home). */
  home?: boolean;
  /** 하위 화면 상단 바의 제목(p, h1 아님). */
  title?: string;
  /** 검색 칸의 처음 값(보드 HeaderDesktop · TopBarMobile query). */
  query?: string;
}

const MENU: readonly { key: HeaderMenu; label: string; href: string }[] = [
  { key: "brawlers", label: "브롤러", href: routes.brawlers() },
  { key: "events", label: "이벤트", href: routes.events() },
  { key: "ranking", label: "랭킹", href: routes.rankings() },
];

/**
 * 흰 글자 워드마크(933×219). 헤더 띠 위에만 둔다. 높이는 DS CSS(24px)가 정한다.
 * 늘 첫 화면 맨 위라 미루지 않고 바로 받는다(lazy 면 /rankings 처럼 로고가 가장 큰 그림인 쪽의 LCP 가 늦었다, 2026-12-11 SEO 감사).
 */
function Logo() {
  return (
    <Link className="isg-header__logo" href={routes.home()}>
      <Image src={siteConfig.logo} alt={siteConfig.name} width={933} height={219} unoptimized loading="eager" />
    </Link>
  );
}

function SearchLink() {
  return (
    <Link className="isg-btn isg-btn--icon" href={routes.search()} aria-label="통합 검색">
      <Search className="isg-icon" aria-hidden="true" />
    </Link>
  );
}

/**
 * 모든 화면 위의 헤더(README AppHeader): `header.isg-header` 안에 데스크탑 막대와 1024 미만 상단 바를 함께 두고
 * CSS 가 1024 에서 하나만 보인다. 상태 · 이벤트가 있는 잎(검색 칸 · 뒤로)만 클라이언트 부품이다.
 */
export function AppHeader({ current, mobile, home = false, title, query }: AppHeaderProps) {
  return (
    <header
      className={clsx(
        "isg-header",
        mobile === "sub" && "isg-header--sub",
        mobile === "search" && "isg-header--search",
        mobile === null && "hidden lg:block",
      )}
    >
      {/* DS 의 `.isg-header--sub .isg-header__bar`(왼쪽 4px)가 데스크탑 막대에도 걸린다: 막대의 거터를 되돌린다. */}
      <div className={clsx("isg-header__bar isg-header__desktop", mobile === "sub" && "pl-(--gutter-desktop)")}>
        {home ? null : <Logo />}
        {/* 홈은 로고가 없어 첫 메뉴 칸의 안쪽 여백만큼 당겨 내용 시작선에 맞춘다(보드 HeaderDesktop home). */}
        <nav className={clsx("isg-header__nav", home && "-ml-12")} aria-label="주 메뉴">
          {MENU.map((m) => (
            <Link
              key={m.key}
              className="isg-header__nav-link"
              href={m.href}
              aria-current={current === m.key ? "page" : undefined}
            >
              <span className="isg-header__nav-label" data-label={m.label}>
                {m.label}
              </span>
              <LinkPending />
            </Link>
          ))}
        </nav>
        {home ? null : <HeaderSearchField variant="header" initialQuery={query} />}
      </div>
      {mobile === "root" ? (
        <div className="isg-header__bar isg-header__mobile">
          <Logo />
          <span className="isg-header__spacer" />
          <SearchLink />
        </div>
      ) : mobile === "sub" ? (
        <div className="isg-header__bar isg-header__mobile">
          <BackButton />
          <p className="isg-header__title">{title}</p>
          <SearchLink />
        </div>
      ) : mobile === "search" ? (
        <div className="isg-header__bar isg-header__mobile">
          <BackButton />
          <HeaderSearchField variant="page" initialQuery={query} />
        </div>
      ) : null}
    </header>
  );
}
