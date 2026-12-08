package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerRankCount(
    val brawlerId: BrawlStarsId,
    val rankCount: RankCount,
) {
    fun toStatisticsItem() =
        BrawlerRankStatisticsItem(
            brawlerId = brawlerId,
            totalBattleCount = rankCount.totalCount,
            averageRank = rankCount.averageRank,
        )
}
