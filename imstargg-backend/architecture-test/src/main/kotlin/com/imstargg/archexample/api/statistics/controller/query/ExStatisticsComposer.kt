package com.imstargg.archexample.api.statistics.controller.query

import com.imstargg.archexample.api.brawlstars.application.ExBrawlerService
import com.imstargg.archexample.api.brawlstars.controller.v1.response.ExBrawlerResponse

class ExStatisticsComposer(
    private val brawlerService: ExBrawlerService,
) {
    fun brawlers(): List<ExBrawlerResponse> = emptyList()
}
