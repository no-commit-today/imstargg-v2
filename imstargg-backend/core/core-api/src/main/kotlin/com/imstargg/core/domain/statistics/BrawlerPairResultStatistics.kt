package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId

data class BrawlerPairResultStatisticsItem(
    val brawlerId: BrawlStarsId,
    /** [brawlerId] 의 짝. */
    val pairBrawlerId: BrawlStarsId,
    /** X 가 이 짝과 한 팀이었던 전투 수(= X 기준 줄의 `total_count`). */
    val battleCount: Long,
    val pickRate: Double,
    /** 함께일 때 승률. */
    val winRate: Double,
)

/**
 * 결과형 Pair(아군 조합) 통계 — 브롤러 X 기준 2인 줄 목록.
 * 분모·battleCount 의미와 정정 이력은 [StatsRate.pickRate] 가 정본, 하한·상위 N·목록 순서는 [ComboStatsPolicy].
 * [BrawlerTrioResultStatistics] 와 규칙이 같은 평행 사본이다 — 통합하지 말 것 (중복 유지 + 테스트 고정).
 * Enemy 통계와도 구조가 닮았지만 의미가 다른 별개 모델이다.
 */
data class BrawlerPairResultStatistics(
    val items: List<BrawlerPairResultStatisticsItem>,
) {
    companion object {
        /**
         * @param counts 한 (패치, 티어 구간)에서 X 기준 2인 줄 전부. 픽률 분모(X 의 팀 수)는 하한을 적용하기 전
         *   전체 줄에서 [StatsRate.pairTeamCount] 로 낸다.
         */
        fun create(counts: List<BrawlerPairResultCount>): BrawlerPairResultStatistics {
            val baselineWinRate = ComboStatsPolicy.baselineWinRate(counts.map { it.resultCount })
            val teamCount = StatsRate.pairTeamCount(counts.sumOf { it.resultCount.totalCount })
            val items =
                counts
                    .filter { it.resultCount.totalCount >= ComboStatsPolicy.BRAWLER_MIN_BATTLE_COUNT }
                    .map { count ->
                        BrawlerPairResultStatisticsItem(
                            brawlerId = count.brawlerId,
                            pairBrawlerId = count.pairBrawlerId,
                            battleCount = count.resultCount.totalCount,
                            pickRate = StatsRate.pickRate(count.resultCount.totalCount, teamCount),
                            winRate = count.resultCount.winRate,
                        ) to ComboStatsPolicy.shrunkWinRate(count.resultCount, baselineWinRate)
                    }.sortedWith(
                        compareByDescending<Pair<BrawlerPairResultStatisticsItem, Double>> { it.second }
                            .thenByDescending { it.first.battleCount }
                            .thenBy { it.first.pairBrawlerId.value },
                    ).map { it.first }
                    .take(ComboStatsPolicy.BRAWLER_TOP_N)
            return BrawlerPairResultStatistics(items = items)
        }
    }
}
