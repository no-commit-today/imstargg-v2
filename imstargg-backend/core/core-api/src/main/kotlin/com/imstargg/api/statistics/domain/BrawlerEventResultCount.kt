package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerEventResultCount(
    val eventId: BrawlStarsId,
    val brawlerId: BrawlStarsId,
    val resultCount: ResultCount,
    val starPlayerCount: Long,
)
