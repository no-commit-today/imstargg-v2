import { Tab, Tabs } from "@/ds/components";
import { RANKING_TABS, type RankingTab } from "../_lib/rankingTabs";

/** 랭킹 종류 탭(주소 탭). 요청 때 그리는 쪽이라 누르면 받고, 그동안 누른 탭에 대기 표지가 선다. */
export function RankingTabs({ current }: { current: RankingTab }) {
  return (
    <Tabs label="랭킹 종류">
      {RANKING_TABS.map((t) => (
        <Tab key={t.key} href={t.href} label={t.label} current={t.key === current ? "page" : undefined} />
      ))}
    </Tabs>
  );
}
