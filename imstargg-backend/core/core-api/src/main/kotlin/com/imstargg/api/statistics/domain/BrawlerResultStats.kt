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
    /** 밴 전투 중 이 브롤러가 밴된 비율(0.0 ~ 1.0). 범위의 밴 전투 수가 0 이면 null. 정의는 [StatsRate.banRate]. */
    val banRate: Double?,
)

/**
 * 결과형 통계 - 브롤러 단위. 분모·battleCount 의미는 [StatsRate.pickRate] 가 정본.
 */
data class BrawlerResultStats(
    val totalBattleCount: Long,
    val items: List<BrawlerResultStatsItem>,
) {
    companion object {
        /**
         * @param banCounts 조회 범위 안 밴 통계 줄 전부. 밴률의 분모가 이 줄 전부에서 나오므로 픽이 있는 브롤러로 거르지 않고 넘긴다.
         *   밴만 되고 픽이 없는 브롤러는 항목을 더하지 않는다.
         */
        fun create(
            rows: List<BrawlerEventResultCount>,
            banCounts: List<BrawlerBanCount>,
        ): BrawlerResultStats {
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

            // 분모는 거르기 전 밴 줄 전부에서 낸다. 픽이 있는 브롤러로 먼저 거르면 밴률이 100% 를 넘을 수 있다.
            val banBattleCount = StatsRate.banBattleCount(banCounts.sumOf { it.totalCount })
            val bannedBattleCounts: Map<BrawlStarsId, Long> =
                banCounts
                    .groupBy { it.brawlerId }
                    .mapValues { (_, brawlerBanCounts) -> brawlerBanCounts.sumOf { it.battleCount } }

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
                        banRate = StatsRate.banRate(bannedBattleCounts[agg.brawlerId] ?: 0L, banBattleCount),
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
