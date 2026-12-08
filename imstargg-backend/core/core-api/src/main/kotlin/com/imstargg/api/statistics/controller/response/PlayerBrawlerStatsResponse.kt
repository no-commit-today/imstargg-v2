package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse
import java.time.LocalDate

data class PlayerBrawlerStatsItemResponse(
    val brawler: BrawlerResponse?,
    val totalBattleCount: Long,
    val victoryCount: Long,
    val defeatCount: Long,
    val drawCount: Long,
    val winRate: Double,
)

data class PlayerBrawlerStatsResponse(
    val startBattleDate: LocalDate,
    val endBattleDate: LocalDate,
    val totalBattleCount: Long,
    val items: List<PlayerBrawlerStatsItemResponse>,
)
