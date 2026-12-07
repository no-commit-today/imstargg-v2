package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsRankBattleEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate

interface StatsRankBattleJpaRepository :
    JpaRepository<StatsRankBattleEntity, Long>,
    StatsRankBattleJpaRepositoryCustom {
    fun existsByBattleDateAndEventBrawlStarsId(
        battleDate: LocalDate,
        eventBrawlStarsId: Long,
    ): Boolean
}
