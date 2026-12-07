package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.statistics.domain.BrawlerRankStatisticsItem

data class BrawlerRankStatisticsResponse(
    val brawler: BrawlerResponse?,
    val totalBattleCount: Long,
    val averageRank: Double,
) {
    companion object {
        fun of(
            item: BrawlerRankStatisticsItem,
            brawler: BrawlerResponse?,
        ) = BrawlerRankStatisticsResponse(
            brawler = brawler,
            totalBattleCount = item.totalBattleCount,
            averageRank = item.averageRank,
        )
    }
}
