package com.imstargg.batch.statistics.domain

import com.imstargg.core.enums.StatsTierRange

data class BrawlerEnemyBattleStatsKey(
    val brawlerBrawlStarsId: Long,
    val enemyBrawlerBrawlStarsId: Long,
    val tierRange: StatsTierRange,
)
