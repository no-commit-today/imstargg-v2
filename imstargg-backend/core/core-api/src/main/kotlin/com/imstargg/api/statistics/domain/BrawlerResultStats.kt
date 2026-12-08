package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerResultStatsItem(
    val brawlerId: BrawlStarsId,
    /** 해당 브롤러가 등장한 슬롯 수 (= 전투 기록 수). 전체 표본은 wrapper 의 `totalBattleCount` 참조. */
    val battleCount: Long,
    val pickRate: Double,
    val winRate: Double,
    val starPlayerRate: Double,
    val tierScore: BrawlerTierScore,
)

/**
 * 결과형 통계 - 브롤러 단위. 분모·battleCount 의미와 정정 이력은 [StatsRate.pickRate] 가 정본.
 */
data class BrawlerResultStats(
    val totalBattleCount: Long,
    val items: List<BrawlerResultStatsItem>,
) {
    companion object {
        fun create(rows: List<BrawlerEventResultCount>): BrawlerResultStats {
            if (rows.isEmpty()) {
                return BrawlerResultStats(totalBattleCount = 0L, items = emptyList())
            }

            val totalBattleCount: Long = StatsRate.resultGameCount(rows.sumOf { it.resultCount.totalCount })

            val brawlerAggregates =
                rows
                    .groupBy { it.brawlerId }
                    .map { (brawlerId, brawlerRows) ->
                        BrawlerResultCount(
                            brawlerId = brawlerId,
                            resultCount = brawlerRows.map { it.resultCount }.reduce(ResultCount::merge),
                            starPlayerCount = brawlerRows.sumOf { it.starPlayerCount },
                        )
                    }
            val tierScores =
                BrawlerTierScore.create(
                    brawlerAggregates.associate { it.brawlerId to it.resultCount },
                )

            val items =
                brawlerAggregates.map { agg ->
                    val brawlerSlotSum = agg.resultCount.totalCount
                    BrawlerResultStatsItem(
                        brawlerId = agg.brawlerId,
                        battleCount = brawlerSlotSum,
                        pickRate = StatsRate.pickRate(brawlerSlotSum, totalBattleCount),
                        winRate = agg.resultCount.winRate,
                        starPlayerRate =
                            StatsRate.starPlayerRate(
                                agg.starPlayerCount,
                                agg.resultCount.totalCount,
                            ),
                        tierScore = tierScores.getValue(agg.brawlerId),
                    )
                }
            return BrawlerResultStats(
                totalBattleCount = totalBattleCount,
                items =
                    items.sortedWith(
                        compareByDescending<BrawlerResultStatsItem> { it.tierScore.tier != null }
                            .thenByDescending { it.tierScore.value }
                            .thenByDescending { it.battleCount },
                    ),
            )
        }
    }
}
