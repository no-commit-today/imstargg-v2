/**
 * 이름만으로 헷갈리는 지표의 설명(디자인 시스템 README MetricDescription 의 표와 같은 글). 같은 이름은 어느 화면에서나 같은 글이다.
 * 무엇에 견준 값인지, 누구의 값인지, 누구 가운데의 비율인지만 말한다. 티어를 매기는 방식과 세는 기준은 쓰지 않는다.
 */
export const METRIC_DESCRIPTION = {
  overallDiff: "모든 이벤트에서의 승률과 견준 차이예요. +면 이 이벤트에서 평소보다 더 잘 이겨요.",
  pickRate: "전투 100판에 이 브롤러가 나온 횟수예요.",
  banRate: "경쟁전에서 이 브롤러가 밴된 비율이에요.",
  starPlayerRate: "스타플레이어로 뽑힌 비율이에요.",
  averageRank: "전투를 마친 순위의 평균이에요. 작을수록 좋아요.",
  pairWinRate: "이 브롤러와 한 팀일 때의 승률이에요.",
  trioWinRate: "세 브롤러가 한 팀일 때의 승률이에요.",
  ownershipRate: "이 브롤러를 가진 플레이어 가운데 이 아이템도 가진 비율이에요. 전투에서 쓴 비율은 아니에요.",
  // "몇 % 안" 은 붙어 다닌다(줄바꿈 없는 빈칸).
  trophyPercentile: "ImStarGG에 기록된 플레이어 가운데 트로피가 위에서 몇\u00a0%\u00a0안인지예요. 작을수록 높은 순위예요.",
  rankedPercentile: "ImStarGG에 기록된 플레이어 가운데 경쟁전 점수가 위에서 몇\u00a0%\u00a0안인지예요. 작을수록 높은 순위예요.",
  brawlerTrophyPercentile: "이 브롤러를 가진 플레이어 가운데 트로피가 위에서 몇\u00a0%\u00a0안인지예요. 작을수록 높은 순위예요.",
} as const;

/** 어려운 · 쉬운 상대 표의 승률: 행의 상대가 아니라 이 화면의 브롤러의 승률이다. */
export const enemyWinRateDescription = (brawlerName: string) => `이 브롤러를 상대한 ${brawlerName}의 승률이에요.`;
