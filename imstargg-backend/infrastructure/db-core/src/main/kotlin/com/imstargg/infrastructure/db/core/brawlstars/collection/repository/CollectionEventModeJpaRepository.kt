package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import org.springframework.data.jpa.repository.JpaRepository

interface CollectionEventModeJpaRepository : JpaRepository<CollectionEventModeEntity, Long> {
    fun findByEventModeBrawlStarsId(eventModeBrawlStarsId: Long): CollectionEventModeEntity?
}
