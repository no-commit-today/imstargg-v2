"use client";

import { useQuery } from "@tanstack/react-query";
import { Button, Skeleton, TablePins } from "@/ds/components";
import { statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { hardestEnemies } from "../_lib/brawlerRows";

/**
 * 모바일 펼친 행의 '상대하기 어려운 브롤러'(핀 + 이름 셋). 펼친 행이 처음 그려질 때 마운트되어 상대 통계를 한 번 받고,
 * 접어도 남아 있어 다시 펼칠 때 다시 받지 않는다(ExpandableRow). 같은 티어 · 패치 키다.
 * 조건이 바뀌면 앞 조건의 상대를 남기지 않는다(keepPreviousData 없음): 새 값이 올 때까지 받는 중 덩어리를 보인다.
 */
export function HardEnemies({ brawlerId, filter }: { brawlerId: number; filter: StatsFilter }) {
  const query = useQuery(statisticsQueries.enemyResult(brawlerId, filter));

  if (query.isError)
    return (
      <span className="flex items-center gap-8">
        <span className="isg-table__empty">통계를 불러오지 못했어요</span>
        <Button variant="text" dense onClick={() => void query.refetch()}>
          다시 시도
        </Button>
      </span>
    );
  if (!query.data)
    return (
      <span aria-busy="true">
        <Skeleton width={144} />
      </span>
    );
  // 목록 행처럼 미리 받지 않는다: 펼칠 때마다 상세 셋을 첫 요청 생성시키지 않게(조정자 결정 2026-12-08).
  return <TablePins pins={hardestEnemies(query.data)} prefetch={false} />;
}
