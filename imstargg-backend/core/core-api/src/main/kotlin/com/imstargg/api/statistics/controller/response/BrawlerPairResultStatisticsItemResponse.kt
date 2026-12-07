package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse

data class BrawlerPairResultStatisticsItemResponse(
    val brawler: BrawlerResponse?,
    val pairBrawler: BrawlerResponse?,
    val battleCount: Long,
    val pickRate: Double,
    val winRate: Double,
)
