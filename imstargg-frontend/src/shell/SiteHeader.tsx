import { AppHeader, type HeaderMenu } from "./AppHeader";

export type NavKey = "home" | "brawlers" | "events" | "ranking" | "none";

export interface SiteHeaderProps {
  /** 보드 HeaderDesktop 의 current. home · none 은 켜진 메뉴가 없다. */
  current: NavKey;
  /** 보드 TopBarMobile 의 mode. home 은 모바일 상단 바가 없고 데스크탑은 HeaderDesktop home(메뉴만)이다. */
  variant: "home" | "root" | "sub" | "search";
  /** sub 의 상단 바 제목. 서버가 넘겨 첫 HTML 에 들어간다. */
  title?: string;
  /** search 의 검색 칸 값(데스크탑 헤더 칸 · 모바일 상단 바 칸). */
  query?: string;
}

/**
 * 사이트 헤더. 루트 레이아웃이 아니라 각 페이지가 보드의 모양으로 그린다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절 '헤더의 자리'):
 * 홈은 home, 목록 · 문서 · 404 · 오류는 root, 상세 · 클럽은 sub(제목), `/search` 는 search.
 */
export function SiteHeader({ current, variant, title, query }: SiteHeaderProps) {
  const menu: HeaderMenu | null = current === "home" || current === "none" ? null : current;
  return (
    <AppHeader
      current={menu}
      mobile={variant === "home" ? null : variant}
      home={variant === "home"}
      title={title}
      query={query}
    />
  );
}
