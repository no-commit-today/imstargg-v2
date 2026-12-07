package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.StatsEventModeEntity
import org.springframework.data.jpa.repository.JpaRepository

interface StatsEventModeJpaRepository : JpaRepository<StatsEventModeEntity, Long> {
    fun findByEventModeBrawlStarsId(eventModeBrawlStarsId: Long): StatsEventModeEntity?
}
