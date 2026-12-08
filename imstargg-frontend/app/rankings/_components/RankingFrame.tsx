import type { ReactNode } from "react";
import { Tab, Tabs } from "@/ds/components";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";

export type RankingTab = "players" | "clubs" | "brawlers";

const TABS: readonly { key: RankingTab; label: string; href: string }[] = [
  { key: "players", label: "플레이어", href: routes.rankings() },
  { key: "clubs", label: "클럽", href: routes.clubRankings() },
  { key: "brawlers", label: "브롤러별", href: routes.brawlerRankings() },
];

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데(l-main-mobile), 1024 이상 거터 24 · 최대 1280(l-main-desktop). */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/**
 * 랭킹 세 주소의 틀(보드 RankingDesktop · RankingMobile): 헤더(랭킹 메뉴 · 로고형 상단 바) → h1 '랭킹'(1024 미만 isg-sr) →
 * 탭 셋(주소 탭, 세 쪽 모두 ISR 이라 미리 받기를 둔다) → 거르기 줄 · 표(children).
 * 1024 이상은 왼쪽 정렬 최대 800 묶음(보드 `.l-rank`) 안에서 24 간격, 미만은 16 간격(보드 l-stack-16).
 * 랭킹 갱신 시각('최근 업데이트')은 응답에 없어 그리지 않는다.
 */
export function RankingFrame({ current, children }: { current: RankingTab; children: ReactNode }) {
  return (
    <>
      <SiteHeader current="ranking" variant="root" />
      <main className={`${CONTENT} flex flex-1 flex-col pt-16 pb-32 lg:pt-32 lg:pb-48`}>
        <div className="flex w-full flex-col gap-16 lg:max-w-800 lg:gap-24">
          <h1 className="isg-sr title-1 lg:not-sr-only">랭킹</h1>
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
