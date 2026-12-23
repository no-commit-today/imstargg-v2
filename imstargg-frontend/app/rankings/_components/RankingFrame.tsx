import type { ReactNode } from "react";
import { PageHead, type PageHeadArt } from "@/ds/components";
import { routes } from "@/lib/routes";
import { breadcrumbJsonLd } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { SiteHeader } from "@/shell/SiteHeader";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { RANKING_TABS, type RankingTab } from "../_lib/rankingTabs";

const ART: readonly PageHeadArt[] = [{ src: "/assets/champie_trophy_pin.webp", height: 104 }];

/**
 * 랭킹 세 주소의 틀(보드 RankingDesktop · RankingMobile): 헤더(랭킹 메뉴) → 목록 머리(폭을 다 쓰는 띠) → 내용 묶음(children: 탭 · 거르기 · 표 · 옆 칸).
 * 랭킹 갱신 시각('최근 업데이트')은 응답에 없어 그리지 않는다.
 */
export function RankingFrame({ current, children }: { current: RankingTab; children: ReactNode }) {
  const tab = RANKING_TABS.find((t) => t.key === current)!;
  // 이동 경로: 홈 › 랭킹(플레이어 탭이 랭킹의 첫 주소) › 클럽 · 브롤러별.
  const trail = [{ name: "랭킹", path: routes.rankings() }];
  if (tab.href !== routes.rankings()) trail.push({ name: tab.label, path: tab.href });
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(trail)} />
      <SiteHeader menu="ranking" />
      <main className="flex flex-1 flex-col">
        <PageHead title="트로피 랭킹" iconUrl="/assets/icon_leaderboards.png" desc={tab.desc} art={ART} />
        <div className={`${PAGE_CONTENT} pt-12 pb-32 md:pt-20 md:pb-48`}>{children}</div>
      </main>
    </>
  );
}
