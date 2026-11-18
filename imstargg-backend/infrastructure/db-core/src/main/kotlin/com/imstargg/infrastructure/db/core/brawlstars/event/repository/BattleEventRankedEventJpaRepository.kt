package com.imstargg.infrastructure.db.core.brawlstars.event.repository

import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventRankedEventEntity
import org.springframework.data.jpa.repository.JpaRepository

interface BattleEventRankedEventJpaRepository : JpaRepository<BattleEventRankedEventEntity, Long> {
    fun findAllByRankedSeasonId(rankedSeasonId: Int): List<BattleEventRankedEventEntity>
}
