package com.imstargg.core.domain.statistics

import com.imstargg.core.domain.brawlstars.BrawlStarsId

data class BrawlerTrioResultStatisticsItem(
    val brawlerId: BrawlStarsId,
    /** [brawlerId] 의 두 짝(짝1, 짝2 순 = id 오름차순). */
    val pairBrawlerIds: List<BrawlStarsId>,
    /** X 가 이 두 짝과 한 팀이었던 전투 수(= X 기준 줄의 `total_count`). */
    val battleCount: Long,
    val pickRate: Double,
    /** 함께일 때 승률. */
    val winRate: Double,
)

/**
 * 결과형 Trio(아군 3인 조합) 통계 — 브롤러 X 기준 3인 줄 목록.
 * 분모·battleCount 의미와 정정 이력은 [StatsRate.pickRate] 가 정본, 하한·상위 N·목록 순서는 [ComboStatsPolicy].
 * [BrawlerPairResultStatistics] 와 규칙이 같은 평행 사본이다 — 통합하지 말 것 (중복 유지 + 테스트 고정).
 * 다른 점은 분모다. X 의 팀 하나는 X 기준 3인 줄 하나로 쌓여 줄 합이 곧 X 의 팀 수다(÷2 하지 않는다).
 */
data class BrawlerTrioResultStatistics(
    val items: List<BrawlerTrioResultStatisticsItem>,
) {
    companion object {
        /**
         * @param counts 한 (패치, 티어 구간)에서 X 기준 3인 줄 전부. 픽률 분모(X 의 팀 수)는 하한을 적용하기 전
         *   전체 줄의 `total_count` 합 그대로다.
         */
        fun create(counts: List<BrawlerTrioResultCount>): BrawlerTrioResultStatistics {
            val baselineWinRate = ComboStatsPolicy.baselineWinRate(counts.map { it.resultCount })
            val teamCount = counts.sumOf { it.resultCount.totalCount }
            val items =
                counts
                    .filter { it.resultCount.totalCount >= ComboStatsPolicy.BRAWLER_MIN_BATTLE_COUNT }
                    .map { count ->
                        BrawlerTrioResultStatisticsItem(
                            brawlerId = count.brawlerId,
                            pairBrawlerIds = listOf(count.pairBrawler1Id, count.pairBrawler2Id),
                            battleCount = count.resultCount.totalCount,
                            pickRate = StatsRate.pickRate(count.resultCount.totalCount, teamCount),
                            winRate = count.resultCount.winRate,
                        ) to ComboStatsPolicy.shrunkWinRate(count.resultCount, baselineWinRate)
                    }.sortedWith(
                        compareByDescending<Pair<BrawlerTrioResultStatisticsItem, Double>> { it.second }
                            .thenByDescending { it.first.battleCount }
                            .thenBy { it.first.pairBrawlerIds[0].value }
                            .thenBy { it.first.pairBrawlerIds[1].value },
                    ).map { it.first }
                    .take(ComboStatsPolicy.BRAWLER_TOP_N)
            return BrawlerTrioResultStatistics(items = items)
        }
    }
}
