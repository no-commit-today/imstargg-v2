package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse

data class BrawlerEnemyResultStatisticsItemResponse(
    val brawler: BrawlerResponse?,
    val enemyBrawler: BrawlerResponse?,
    val battleCount: Long,
    val pickRate: Double,
    val winRate: Double,
)
