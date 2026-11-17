package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.core.enums.StatsTierRange

interface BrawlerBattleResultStatsJpaRepositoryCustom {
    fun findAllByPatch(
        brawlStarsPatchId: Long,
        tierRange: StatsTierRange,
        eventBrawlStarsId: Long?,
    ): List<BrawlerEventResultProjection>
}
