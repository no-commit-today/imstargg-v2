package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerResultCount(
    val brawlerId: BrawlStarsId,
    val resultCount: ResultCount,
    val starPlayerCount: Long,
)
