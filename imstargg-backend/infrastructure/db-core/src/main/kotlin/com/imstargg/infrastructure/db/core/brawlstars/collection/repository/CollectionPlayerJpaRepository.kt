package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import org.springframework.data.jpa.repository.JpaRepository

interface CollectionPlayerJpaRepository : JpaRepository<CollectionPlayerEntity, Long> {
    fun findAllByBrawlStarsTagIn(brawlStarsTags: Collection<String>): List<CollectionPlayerEntity>

    fun findTopByOrderByIdDesc(): CollectionPlayerEntity?

    fun findFirstByIdGreaterThanEqualAndStatusOrderByIdAsc(
        id: Long,
        status: CollectionPlayerStatus,
    ): CollectionPlayerEntity?
}
