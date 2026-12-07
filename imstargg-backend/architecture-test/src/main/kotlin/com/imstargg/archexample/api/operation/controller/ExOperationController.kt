package com.imstargg.archexample.api.operation.controller

import com.imstargg.archexample.api.brawlstars.application.ExBrawlerService
import com.imstargg.archexample.api.brawlstars.controller.v1.request.ExBrawlerRequest

class ExOperationController(
    private val brawlerService: ExBrawlerService,
) {
    fun find(request: ExBrawlerRequest) = Unit
}
