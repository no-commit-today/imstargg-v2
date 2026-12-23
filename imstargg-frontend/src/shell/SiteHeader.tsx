import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { LinkPending } from "@/ds/components";
import { HeaderSearchField } from "@/features/search/HeaderSearchField";
import { routes } from "@/lib/routes";
import { siteConfig } from "@/lib/site";
import { HeaderFrame } from "./HeaderFrame";

export type HeaderMenu = "brawlers" | "events" | "ranking";

export interface SiteHeaderProps {
  /** 켜지는 메뉴. 홈 · 플레이어 · 검색 · 문서 · 오류 화면은 null. */
  menu: HeaderMenu | null;
  /** 그 메뉴의 아래 화면이라 부모 메뉴를 켠다(`aria-current="true"`). 모양은 목록과 같다. */
  parent?: boolean;
  /**
   * home: 로고와 검색이 본문에 있어 메뉴만 둔다.
   * search: 744 미만은 검색 칸이 본문 첫 줄에 있어 상단 바에 검색 버튼을 두지 않는다.
   */
  variant?: "home" | "search";
  /** 데스크탑 검색 칸의 처음 값(검색 화면). */
  query?: string;
}

const MENU: readonly { key: HeaderMenu; label: string; href: string }[] = [
  { key: "brawlers", label: "브롤러", href: routes.brawlers() },
  { key: "events", label: "이벤트", href: routes.events() },
  { key: "ranking", label: "랭킹", href: routes.rankings() },
];

function Menu({ menu, parent }: Pick<SiteHeaderProps, "menu" | "parent">) {
  return (
    <nav className="isg-header__nav" aria-label="주 메뉴">
      {MENU.map((m) => (
        <Link
          key={m.key}
          className="isg-header__nav-link"
          href={m.href}
          aria-current={menu !== m.key ? undefined : parent ? "true" : "page"}
        >
          <span className="isg-header__nav-label" data-label={m.label}>
            {m.label}
          </span>
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/** 헤더 띠 위의 로고. 늘 첫 화면 맨 위라 미루지 않고 바로 받는다(lazy 면 LCP 가 늦었다, 2026-12-11 SEO 감사). 높이는 DS CSS 가 정한다. */
function Logo({ src, width, height }: { src: string; width: number; height: number }) {
  return (
    <Link className="isg-header__logo" href={routes.home()}>
      <Image src={src} alt={siteConfig.name} width={width} height={height} unoptimized loading="eager" />
    </Link>
  );
}

/**
 * 모든 화면 위의 헤더이자 하나뿐인 주 메뉴(DS README AppHeader). 두 막대를 함께 두고 CSS 가 744 에서 하나만 보인다:
 * 데스크탑은 글자 로고 · 메뉴 · 통합 검색 칸, 744 미만은 정사각 로고 · 메뉴 · 검색 버튼 한 줄이고 화면 위에 붙는다.
 * 루트 레이아웃이 아니라 각 페이지가 그린다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절 '헤더의 자리').
 * 붙으려면 본문과 같은 부모 안에 있어야 한다: 헤더만 감싸지 않는다.
 */
export function SiteHeader({ menu, parent, variant, query }: SiteHeaderProps) {
  const home = variant === "home";
  return (
    <HeaderFrame>
      <div className="isg-header__bar isg-header__desktop">
        {home ? null : <Logo src={siteConfig.logo} width={933} height={219} />}
        <Menu menu={menu} parent={parent} />
        {home ? null : <HeaderSearchField variant="header" initialQuery={query} />}
      </div>
      <div className="isg-header__bar isg-header__mobile">
        {home ? null : <Logo src={siteConfig.icon} width={36} height={36} />}
        <Menu menu={menu} parent={parent} />
        {variant ? null : (
          <Link className="isg-btn isg-btn--icon" href={routes.search()} aria-label="통합 검색">
            <Search className="isg-icon" aria-hidden="true" />
          </Link>
        )}
      </div>
    </HeaderFrame>
  );
}
