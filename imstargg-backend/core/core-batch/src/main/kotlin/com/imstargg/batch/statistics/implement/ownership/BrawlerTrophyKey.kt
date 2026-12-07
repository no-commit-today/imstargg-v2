package com.imstargg.batch.statistics.implement.ownership

import com.imstargg.core.enums.BrawlerTrophyRange

internal data class BrawlerTrophyKey(
    val brawlerBrawlStarsId: Long,
    val trophyRange: BrawlerTrophyRange,
)
