"use client";

import { useId, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SegmentedControl, type ChoiceOption } from "@/ds/components";
import type { Brawler } from "@/domains/brawler/model";
import { METRIC_DESCRIPTION, enemyWinRateDescription } from "@/domains/statistics/metricDescriptions";
import { statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import type { EnemyResultStatsItem, PairResultStatsItem, TrioResultStatsItem } from "@/domains/statistics/model";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { withPartner } from "../_lib/heroView";
import { easyMatchups, hardMatchups, pairMatchups, trioMatchups, type MatchupRow } from "../_lib/matchupRows";
import { MatchupCard } from "./MatchupCard";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry, type Retry } from "@/web/queryFailed";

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
  /** 머리 지표에 이벤트를 골랐는가: 이 절은 이벤트를 따르지 않으므로 제목 옆에 '모든 이벤트' 를 단다. */
  eventPicked: boolean;
  /** 기본 조건(트로피 1,000+ · 최신 패치)인가: 그때만 서버 값을 initialData 로 쓴다. */
  isDefault: boolean;
  initial: { enemy: EnemyResultStatsItem[] | null; pair: PairResultStatsItem[] | null; trio: TrioResultStatsItem[] | null };
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
};

/**
 * 쿼리 하나의 카드 상태: 받는 중(앞 표 위) · 앞 값 없이 실패했을 때 다시 받기 · 성공 뒤 포커스를 받을 카드 제목.
 * 줄은 부르는 쪽이 데이터로 만든다.
 */
function cardState(busy: boolean, retry: Retry<unknown>, rows: MatchupRow[] | undefined) {
  return {
    rows,
    busy,
    onRetry: rows === undefined && retry.failed ? retry.retry : null,
    retrying: retry.retrying,
    titleRef: retry.focusRef,
  };
}

/**
 * '이기는 법'(보드 BrawlerDesktop · BrawlerMobile `#matchups`). 카드 넷을 늘 그리고, 744 이상은 2열 격자로 넷 다,
 * 744 미만은 세그먼트(상대 목록 · 조합 목록)가 고른 카드만 보인다(CSS 로만 가른다). 티어 · 패치를 바꾸는 동안은
 * 앞 표를 두고 aria-busy 다. 광고는 화면 관례대로 '데이터가 있는' 때만 절 바로 뒤에 둔다: 카드 가운데 표가 하나라도 있을 때다
 * (모두 받는 중 · 실패 · 데이터가 부족해요면 없다). fragment 로 돌려 광고도 main 의 flex 항목이 된다.
 */
export function MatchupSection({ brawler, filter, eventPicked, isDefault, initial, renderedAt }: MatchupSectionProps) {
  const titleId = useId();
  const [enemyPick, setEnemyPick] = useState<EnemyPick>("hard");
  const [comboPick, setComboPick] = useState<ComboPick>("pair");
  const common = { placeholderData: keepPreviousData } as const;
  const enemy = useQuery({
    ...statsQueries.enemyResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.enemy : null, renderedAt),
    ...common,
  });
  const pair = useQuery({
    ...statsQueries.pairResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.pair : null, renderedAt),
    ...common,
  });
  const trio = useQuery({
    ...statsQueries.trioResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.trio : null, renderedAt),
    ...common,
  });

  const enemyRetry = useRetry(enemy);
  const pairRetry = useRetry(pair);
  const trioRetry = useRetry(trio);
  const enemyData = enemyRetry.data;
  const pairData = pairRetry.data;
  const trioData = trioRetry.data;
  const hardRows = useMemo(() => enemyData && hardMatchups(enemyData), [enemyData]);
  const easyRows = useMemo(() => enemyData && easyMatchups(enemyData), [enemyData]);
  const pairRows = useMemo(() => pairData && pairMatchups(pairData), [pairData]);
  const trioRows = useMemo(() => trioData && trioMatchups(trioData), [trioData]);
  // 상대 두 카드는 한 쿼리다: 성공 뒤 포커스는 [다시 시도] 를 누른 카드의 제목으로 간다(744 미만은 다른 카드가 숨어 있다).
  const [enemyRetried, setEnemyRetried] = useState<EnemyPick>("hard");
  const enemyCard = (pick: EnemyPick, rows: MatchupRow[] | undefined) => {
    const state = cardState(enemy.isPlaceholderData, enemyRetry, rows);
    return {
      ...state,
      onRetry: state.onRetry
        ? () => {
            setEnemyRetried(pick);
            enemyRetry.retry();
          }
        : null,
      titleRef: enemyRetried === pick ? enemyRetry.focusRef : undefined,
    };
  };
  const hard = enemyCard("hard", hardRows);
  const easy = enemyCard("easy", easyRows);
  const pairs = cardState(pair.isPlaceholderData, pairRetry, pairRows);
  const trios = cardState(trio.isPlaceholderData, trioRetry, trioRows);

  const hasTable = [hardRows, easyRows, pairRows, trioRows].some((rows) => rows !== undefined && rows.length > 0);

  const enemyColumns = { subject: "상대", rate: "승률", rateDescription: enemyWinRateDescription(brawler.name) };
  const pairColumns = { subject: "팀원", rate: "조합 승률", rateDescription: METRIC_DESCRIPTION.pairWinRate };
  const trioColumns = { ...pairColumns, rateDescription: METRIC_DESCRIPTION.trioWinRate };

  return (
    <>
      <section id="matchups" className="flex flex-col gap-12" aria-labelledby={titleId}>
        <div className="flex items-center gap-8">
          <h2 id={titleId} className="isg-section-title">
            이기는 법
          </h2>
          {eventPicked ? <span className="isg-tag">모든 이벤트</span> : null}
        </div>
        <div className="flex flex-col gap-12 md:grid md:grid-cols-2 md:gap-16">
          <div className="flex flex-col gap-8 md:contents">
            <SegmentedControl label="상대 목록" value={enemyPick} options={ENEMY_OPTIONS} onValueChange={setEnemyPick} className="md:hidden" />
            <MatchupCard
              title={`${brawler.name}에게 어려운 상대`}
              dialogTitle={`${brawler.name}에게 어려운 상대`}
              columns={enemyColumns}
              hiddenOnMobile={enemyPick !== "hard"}
              {...hard}
            />
            <MatchupCard
              title={`${brawler.name}에게 쉬운 상대`}
              dialogTitle={`${brawler.name}에게 쉬운 상대`}
              columns={enemyColumns}
              hiddenOnMobile={enemyPick !== "easy"}
              {...easy}
            />
          </div>
          <div className="flex flex-col gap-8 md:contents">
            <SegmentedControl label="조합 목록" value={comboPick} options={COMBO_OPTIONS} onValueChange={setComboPick} className="md:hidden" />
            <MatchupCard
              title="함께하면 좋은 브롤러"
              dialogTitle={`${withPartner(brawler.name)} 함께하면 좋은 브롤러`}
              columns={pairColumns}
              hiddenOnMobile={comboPick !== "pair"}
              {...pairs}
            />
            <MatchupCard
              title="함께하면 좋은 3인 조합"
              dialogTitle={`${withPartner(brawler.name)} 함께하면 좋은 3인 조합`}
              columns={trioColumns}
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
