package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class BrawlerEnemyResultCount(
    val brawlerId: BrawlStarsId,
    val enemyBrawlerId: BrawlStarsId,
    val resultCount: ResultCount,
)
