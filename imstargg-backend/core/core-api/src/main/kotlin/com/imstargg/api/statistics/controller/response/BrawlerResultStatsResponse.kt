package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import com.imstargg.api.brawlstars.domain.brawler.Brawlers
import com.imstargg.api.statistics.domain.BrawlerResultStats

data class BrawlerResultStatsItemResponse(
    val brawler: BrawlerResponse?,
    val battleCount: Long,
    val pickRate: Double,
    val winRate: Double,
    val starPlayerRate: Double,
    val tierScore: Int,
    val tier: String?,
    val banRate: Double?,
)

data class BrawlerResultStatsResponse(
    val totalBattleCount: Long,
    val items: List<BrawlerResultStatsItemResponse>,
) {
    companion object {
        fun of(
            stats: BrawlerResultStats,
            brawlers: Brawlers,
        ) = BrawlerResultStatsResponse(
            totalBattleCount = stats.totalBattleCount,
            items =
                stats.items.map { item ->
                    BrawlerResultStatsItemResponse(
                        brawler = brawlers.find(item.brawlerId)?.let { BrawlerResponse.of(it) },
                        battleCount = item.battleCount,
                        pickRate = item.pickRate,
                        winRate = item.winRate,
                        starPlayerRate = item.starPlayerRate,
                        tierScore = item.tierScore.value,
                        tier = item.tierScore.tier?.name,
                        banRate = item.banRate,
                    )
                },
        )
    }
}
