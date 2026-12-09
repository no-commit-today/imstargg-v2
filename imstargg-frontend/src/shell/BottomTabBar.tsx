"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Map as MapIcon, Skull, Trophy, type LucideIcon } from "lucide-react";
import { LinkPending, LinkPendingIcon } from "@/ds/components";
import { routes } from "@/lib/routes";

type Tab = "home" | "brawlers" | "events" | "ranking";

const TABS: readonly { key: Tab; label: string; href: string; icon: LucideIcon }[] = [
  { key: "home", label: "홈", href: routes.home(), icon: House },
  { key: "brawlers", label: "브롤러", href: routes.brawlers(), icon: Skull },
  { key: "events", label: "이벤트", href: routes.events(), icon: MapIcon },
  { key: "ranking", label: "랭킹", href: routes.rankings(), icon: Trophy },
];

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** 주소의 지금 칸. 클럽 상세는 랭킹(보드 ClubMobile), 플레이어 · 검색 · 문서는 켜진 칸이 없다. */
function tabOf(pathname: string): Tab | null {
  if (pathname === "/") return "home";
  if (under(pathname, "/brawlers")) return "brawlers";
  if (under(pathname, "/events")) return "events";
  if (under(pathname, "/rankings") || under(pathname, "/clubs")) return "ranking";
  return null;
}

/**
 * 1024 미만 화면 아래에 고정된 주 메뉴(README BottomTabBar). 1024 이상은 CSS 가 숨긴다.
 * 본문이 가리지 않게 탭 바 높이만큼의 아래 여백은 하단(SiteFooter)이 가진다.
 * 다음 쪽을 기다리는 칸은 대기 표지(눌린 바탕 · 진한 글자)를 품고 아이콘 칸에 진행 아이콘이 겹친다.
 */
export function BottomTabBar() {
  const current = tabOf(usePathname() ?? "/");
  return (
    <nav className="isg-tabbar" aria-label="주 메뉴">
      {TABS.map(({ key, label, href, icon: Icon }) => (
        <Link key={key} className="isg-tabbar__item" href={href} aria-current={current === key ? "page" : undefined}>
          <LinkPendingIcon icon={Icon} />
          {label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}
