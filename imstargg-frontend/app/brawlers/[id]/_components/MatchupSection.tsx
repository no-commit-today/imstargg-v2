"use client";

import { useId, useMemo, useState } from "react";
import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { SegmentedControl, type ChoiceOption } from "@/ds/components";
import type { Brawler } from "@/domains/brawler/model";
import { statisticsQueries, type StatsFilter } from "@/domains/statistics/queries";
import type { EnemyResultStatsItem, PairResultStatsItem, TrioResultStatsItem } from "@/domains/statistics/model";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { withPartner, withSubject } from "../_lib/heroView";
import { easyMatchups, hardMatchups, pairMatchups, trioMatchups, type MatchupRow } from "../_lib/matchupRows";
import { MatchupCard } from "./MatchupCard";
import { serverSnapshot } from "@/web/serverSnapshot";

type EnemyPick = "hard" | "easy";
type ComboPick = "pair" | "trio";
const ENEMY_OPTIONS: readonly ChoiceOption<EnemyPick>[] = [
  { value: "hard", label: "어려운 상대" },
  { value: "easy", label: "쉬운 상대" },
];
const COMBO_OPTIONS: readonly ChoiceOption<ComboPick>[] = [
  { value: "pair", label: "2인 조합" },
  { value: "trio", label: "3인 조합" },
];

export type MatchupSectionProps = {
  brawler: Brawler;
  /** 표와 같은 티어 · 패치. 이벤트는 넣지 않는다(상성 · 조합 API 에 이벤트가 없다). */
  filter: StatsFilter;
  /** 기본 조건(트로피 1,000+ · 최신 패치)인가: 그때만 서버 값을 initialData 로 쓴다. */
  isDefault: boolean;
  initial: { enemy: EnemyResultStatsItem[] | null; pair: PairResultStatsItem[] | null; trio: TrioResultStatsItem[] | null };
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
};

/** 쿼리 하나의 카드 상태: 받는 중(앞 표 위) · 앞 값 없이 실패했을 때 다시 받기. 줄은 부르는 쪽이 데이터로 만든다. */
function cardState(query: UseQueryResult<unknown>, rows: MatchupRow[] | undefined) {
  return {
    rows,
    busy: query.isPlaceholderData,
    onRetry: rows === undefined && query.isError ? () => void query.refetch() : null,
  };
}

/**
 * '이기는 법'(보드 BrawlerDesktop · BrawlerMobile `#matchups`). 카드 넷을 늘 그리고, 1024 이상은 2열 격자로 넷 다,
 * 1024 미만은 세그먼트(상대 목록 · 조합 목록)가 고른 카드만 보인다(CSS 로만 가른다). 티어 · 패치를 바꾸는 동안은
 * 앞 표를 두고 aria-busy 다. 광고는 화면 관례대로 '데이터가 있는' 때만 절 바로 뒤에 둔다: 카드 가운데 표가 하나라도 있을 때다
 * (모두 받는 중 · 실패 · 데이터가 부족해요면 없다). fragment 로 돌려 광고도 main 의 flex 항목이 된다.
 */
export function MatchupSection({ brawler, filter, isDefault, initial, renderedAt }: MatchupSectionProps) {
  const titleId = useId();
  const [enemyPick, setEnemyPick] = useState<EnemyPick>("hard");
  const [comboPick, setComboPick] = useState<ComboPick>("pair");
  const common = { placeholderData: keepPreviousData } as const;
  const enemy = useQuery({
    ...statisticsQueries.enemyResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.enemy : null, renderedAt),
    ...common,
  });
  const pair = useQuery({
    ...statisticsQueries.pairResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.pair : null, renderedAt),
    ...common,
  });
  const trio = useQuery({
    ...statisticsQueries.trioResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.trio : null, renderedAt),
    ...common,
  });

  const hardRows = useMemo(() => enemy.data && hardMatchups(enemy.data), [enemy.data]);
  const easyRows = useMemo(() => enemy.data && easyMatchups(enemy.data), [enemy.data]);
  const pairRows = useMemo(() => pair.data && pairMatchups(pair.data), [pair.data]);
  const trioRows = useMemo(() => trio.data && trioMatchups(trio.data), [trio.data]);
  const hard = cardState(enemy, hardRows);
  const easy = cardState(enemy, easyRows);
  const pairs = cardState(pair, pairRows);
  const trios = cardState(trio, trioRows);

  const hasTable = [hardRows, easyRows, pairRows, trioRows].some((rows) => rows !== undefined && rows.length > 0);

  const enemyColumns = { subject: "상대", rate: `${brawler.name} 승률` };
  const comboColumns = { subject: "팀원", rate: "조합 승률" };

  return (
    <>
      <section id="matchups" className="flex flex-col gap-12" aria-labelledby={titleId}>
        <h2 id={titleId} className="title-section m-0 lg:text-[20px]/[28px] lg:tracking-[-0.02em]">
          이기는 법
        </h2>
        <div className="flex flex-col gap-12 lg:grid lg:grid-cols-[repeat(auto-fit,minmax(440px,1fr))] lg:gap-16">
          <div className="flex flex-col gap-8 lg:contents">
            <SegmentedControl label="상대 목록" value={enemyPick} options={ENEMY_OPTIONS} onValueChange={setEnemyPick} className="lg:hidden" />
            <MatchupCard
              title="상대하기 어려운 브롤러"
              dialogTitle={`${withSubject(brawler.name)} 상대하기 어려운 브롤러`}
              columns={enemyColumns}
              hiddenOnMobile={enemyPick !== "hard"}
              {...hard}
            />
            <MatchupCard
              title="상대하기 쉬운 브롤러"
              dialogTitle={`${withSubject(brawler.name)} 상대하기 쉬운 브롤러`}
              columns={enemyColumns}
              hiddenOnMobile={enemyPick !== "easy"}
              {...easy}
            />
          </div>
          <div className="flex flex-col gap-8 lg:contents">
            <SegmentedControl label="조합 목록" value={comboPick} options={COMBO_OPTIONS} onValueChange={setComboPick} className="lg:hidden" />
            <MatchupCard
              title="함께하면 좋은 브롤러"
              dialogTitle={`${withPartner(brawler.name)} 함께하면 좋은 브롤러`}
              columns={comboColumns}
              hiddenOnMobile={comboPick !== "pair"}
              {...pairs}
            />
            <MatchupCard
              title="함께하면 좋은 3인 조합"
              dialogTitle={`${withPartner(brawler.name)} 함께하면 좋은 3인 조합`}
              columns={comboColumns}
              hiddenOnMobile={comboPick !== "trio"}
              portraitOnlyMobile
              {...trios}
            />
          </div>
        </div>
      </section>
      {hasTable ? <AdUnit slot={AD_SLOTS.brawlerDetail} /> : null}
    </>
  );
}
