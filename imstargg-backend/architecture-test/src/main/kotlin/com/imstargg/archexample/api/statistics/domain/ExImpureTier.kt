package com.imstargg.archexample.api.statistics.domain

import com.imstargg.archexample.api.support.ExPage
import com.imstargg.archexample.infrastructure.db.core.brawlstars.ExBrawlerEntity

class ExImpureTier(
    private val entity: ExBrawlerEntity,
    private val page: ExPage,
)
