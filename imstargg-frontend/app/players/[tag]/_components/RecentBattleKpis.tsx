"use client";

import { KeyMetric } from "@/ds/components";
import { toRecentKpis, type RecentKpis } from "../_lib/headerView";
import { usePlayerBattles } from "../_lib/usePlayerBattles";

function Cells({ kpis }: { kpis: RecentKpis }) {
  return (
    <>
      <KeyMetric label="최근 25전투 승률" value={kpis.winRate} sub={kpis.record ?? undefined} />
      <KeyMetric label="트로피 변동" value={kpis.trophyChange} sub="최근 25전투" />
    </>
  );
}

/** 서버가 첫 쪽을 받지 못한 화면: 배틀 탭 목록의 [다시 시도] 가 받은 첫 쪽을 본다. 이 관찰자는 부르지 않는다. */
function Recovering({ tag }: { tag: string }) {
  const first = usePlayerBattles(tag, null).data?.pages[0] ?? null;
  return <Cells kpis={toRecentKpis(first?.content ?? null)} />;
}

/**
 * 머리 P1 띠의 최근 25전투 두 칸(승률 · 트로피 변동). 서버가 첫 쪽으로 센 값(`kpis`)이 있으면 그대로 그린다.
 * 서버가 첫 쪽을 받지 못했으면(null) '–' 로 두고, 배틀 탭 목록의 [다시 시도] 가 받으면 같은 데이터로 센다.
 * 서버 값이 있을 때는 캐시를 보지 않는다: 브롤러 탭에는 목록이 없어 갱신의 무효화가 이 캐시를 다시 받지 않으므로,
 * 낡은 캐시가 갱신 뒤 서버가 새로 센 값을 가리지 않게 한다.
 */
export function RecentBattleKpis({ tag, kpis }: { tag: string; kpis: RecentKpis | null }) {
  return kpis ? <Cells kpis={kpis} /> : <Recovering tag={tag} />;
}
