"use client";

import { usePathname } from "next/navigation";
import { Tab, Tabs } from "@/ds/components";
import { routes } from "@/lib/routes";

/**
 * 배틀 · 브롤러 탭(README Tabs, 보드 `nav.isg-tabs[aria-label="플레이어 보기"]`). 두 탭이 같은 layout 을 쓰므로
 * 지금 탭은 주소로 가른다(`/brawlers` 로 끝나면 브롤러). 개수는 '보유/전체'.
 */
export function PlayerTabs({ tag, count }: { tag: string; count: string }) {
  const brawlers = usePathname()?.endsWith("/brawlers") ?? false;
  return (
    <Tabs label="플레이어 보기">
      <Tab href={routes.player(tag)} label="배틀" current={brawlers ? undefined : "page"} />
      <Tab href={routes.playerBrawlers(tag)} label="브롤러" count={count} current={brawlers ? "page" : undefined} />
    </Tabs>
  );
}
