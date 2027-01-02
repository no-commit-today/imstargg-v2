import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode, type Ref } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import { easyMatchups, hardMatchups, pairMatchups, trioMatchups, type MatchupRow } from "@/domains/statistics/matchupRows";
import { enemyWinRateDescription, METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { hasFinalConsonant } from "@/lib/korean";
import { Card } from "~/ds/Card";
import { SegmentedControl, type ChoiceOption } from "~/ds/choices";
import { StateView } from "~/ds/StateView";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { useRetry, type Retry } from "~/platform/useRetry";
import { CardFailure } from "./CardFailure";
import { MatchupCard } from "./MatchupCard";
import { matchupColumns } from "./matchupView";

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
const COMBOS = {
  pair: { title: "함께하면 좋은 브롤러", columns: matchupColumns("팀원", "조합 승률", METRIC_DESCRIPTION.pairWinRate) },
  trio: { title: "함께하면 좋은 3인 조합", columns: matchupColumns("팀원", "조합 승률", METRIC_DESCRIPTION.trioWinRate) },
};
/** 패치를 모르는 동안 조회의 자리에 두는 조건. 이것으로는 묻지 않는다. */
const UNKNOWN: StatsFilter = { tierRange: DEFAULT_TIER_RANGE, patchDate: "" };

type Props = {
  brawler: Brawler;
  /** 패치를 아직 모르면 undefined, 하나도 없으면 null. */
  filter: StatsFilter | null | undefined;
  /** 패치 목록을 받지 못했다. */
  blocked: Retry<unknown> | null;
  titleRef?: Ref<HostInstance>;
};

/** 이기는 법: 상대의 카드 하나와 조합의 카드 하나. */
export function MatchupSection({ brawler: { id, name }, filter, blocked, titleRef }: Props): ReactNode {
  const [enemyPick, setEnemyPick] = useState<EnemyPick>("hard");
  const [comboPick, setComboPick] = useState<ComboPick>("pair");
  const asked = filter ?? UNKNOWN;
  // 카드에는 어느 구간의 것인지 적히지 않아 앞 구간의 값만 남기면 된다
  const options = { enabled: !!filter, placeholderData: keepPreviousData } as const;
  const enemy = useMatchups(useQuery({ ...statsQueries.enemyResult(id, asked), ...options }), enemyPick === "hard" ? hardMatchups : easyMatchups);
  const pair = useMatchups(useQuery({ ...statsQueries.pairResult(id, asked), ...options }), pairMatchups);
  // 다른 것보다 세 배 커서 고를 때 받는다
  const trio = useMatchups(useQuery({ ...statsQueries.trioResult(id, asked), ...options, enabled: options.enabled && comboPick === "trio" }), trioMatchups);
  const enemyColumns = useMemo(() => matchupColumns("상대", "승률", enemyWinRateDescription(name)), [name]);

  let cards: ReactNode;
  // 패치가 없으면 통계를 부르지 않는다. 부르지 않은 조회도 연결이 끊기면 연결 없음이라 이것을 먼저 본다
  if (filter === null) cards = <Card flush><StateView type="preparing" message="통계를 준비하고 있어요" /></Card>;
  else if (blocked) cards = <Card flush><CardFailure {...blocked} /></Card>;
  else {
    const enemyTitle = `${name}에게 ${enemyPick === "hard" ? "어려운" : "쉬운"} 상대`;
    const combo = COMBOS[comboPick];
    cards = (
      <>
        <View style={styles.pick}>
          <SegmentedControl label="상대 목록" options={ENEMY_OPTIONS} value={enemyPick} onValueChange={setEnemyPick} />
          <MatchupCard title={enemyTitle} dialogTitle={enemyTitle} columns={enemyColumns} {...enemy} />
        </View>
        <View style={styles.pick}>
          <SegmentedControl label="조합 목록" options={COMBO_OPTIONS} value={comboPick} onValueChange={setComboPick} />
          <MatchupCard
            title={combo.title}
            dialogTitle={`${name}${hasFinalConsonant(name) ? "과" : "와"} ${combo.title}`}
            columns={combo.columns}
            {...(comboPick === "pair" ? pair : trio)}
          />
        </View>
      </>
    );
  }
  return (
    <View style={styles.section}>
      <Text ref={titleRef} type="title-section" role="heading">이기는 법</Text>
      {cards}
    </View>
  );
}

/** 조회 하나로 그리는 카드의 줄과 상태. */
function useMatchups<T>(query: UseQueryResult<T>, toRows: (items: T) => MatchupRow[]) {
  const retry = useRetry(query);
  const { data } = retry;
  return { rows: useMemo(() => data && toRows(data), [data, toRows]), busy: query.isPlaceholderData, retry };
}

const styles = StyleSheet.create({
  section: { gap: space[12] },
  pick: { gap: space[8] },
});
