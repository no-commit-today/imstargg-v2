package com.imstargg.api.statistics.controller.response

import com.imstargg.api.brawlstars.controller.response.BrawlerResponse

data class BrawlerTrioResultStatisticsItemResponse(
    val brawler: BrawlerResponse?,
    val pairBrawlers: List<BrawlerResponse?>,
    val battleCount: Long,
    val pickRate: Double,
    val winRate: Double,
)
