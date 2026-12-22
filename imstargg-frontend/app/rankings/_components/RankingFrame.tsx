import type { ReactNode } from "react";
import { GameImage, Tab, Tabs } from "@/ds/components";
import { routes } from "@/lib/routes";
import { breadcrumbJsonLd } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { SiteHeader } from "@/shell/SiteHeader";
import { PAGE_CONTENT } from "@/shell/pageContent";

export type RankingTab = "players" | "clubs" | "brawlers";

const TABS: readonly { key: RankingTab; label: string; href: string }[] = [
  { key: "players", label: "플레이어", href: routes.rankings() },
  { key: "clubs", label: "클럽", href: routes.clubRankings() },
  { key: "brawlers", label: "브롤러별", href: routes.brawlerRankings() },
];

/**
 * 랭킹 세 주소의 틀(보드 RankingDesktop · RankingMobile): 헤더(랭킹 메뉴 · 로고형 상단 바) → h1 '랭킹'(744 미만 isg-sr) →
 * 탭 셋(주소 탭, 요청 때 그리는 쪽이라 누르면 받고 그동안 대기 표지가 선다) → 거르기 줄 · 표(children).
 * 744 이상은 왼쪽 정렬 최대 800 묶음(보드 `.l-rank`) 안에서 24 간격, 미만은 16 간격(보드 l-stack-16).
 * 랭킹 갱신 시각('최근 업데이트')은 응답에 없어 그리지 않는다.
 */
export function RankingFrame({ current, children }: { current: RankingTab; children: ReactNode }) {
  const tab = TABS.find((t) => t.key === current)!;
  // 이동 경로: 홈 › 랭킹(플레이어 탭이 랭킹의 첫 주소) › 클럽 · 브롤러별.
  const trail = [{ name: "랭킹", path: routes.rankings() }];
  if (tab.href !== routes.rankings()) trail.push({ name: tab.label, path: tab.href });
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(trail)} />
      <SiteHeader current="ranking" variant="root" />
      <main className={`${PAGE_CONTENT} flex flex-1 flex-col pt-16 pb-32 md:pt-32 md:pb-48`}>
        <div className="flex w-full flex-col gap-16 md:max-w-800 md:gap-24">
          <h1 className="isg-sr title-1 md:not-sr-only">
            <GameImage className="mr-8 inline-block size-32 object-contain align-[-6px]" src="/assets/icon_leaderboards.png" alt="" />
            랭킹
          </h1>
          <Tabs label="랭킹 종류">
            {TABS.map((t) => (
              <Tab key={t.key} href={t.href} label={t.label} current={t.key === current ? "page" : undefined} />
            ))}
          </Tabs>
          {children}
        </div>
      </main>
    </>
  );
}
