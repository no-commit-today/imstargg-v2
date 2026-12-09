package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.statistics.domain.BrawlerRankStatsItem

data class BrawlerRankStatsResponse(
    val brawler: BrawlerResponse?,
    val totalBattleCount: Long,
    val averageRank: Double,
) {
    companion object {
        fun of(
            item: BrawlerRankStatsItem,
            brawler: BrawlerResponse?,
        ) = BrawlerRankStatsResponse(
            brawler = brawler,
            totalBattleCount = item.totalBattleCount,
            averageRank = item.averageRank,
        )
    }
}
