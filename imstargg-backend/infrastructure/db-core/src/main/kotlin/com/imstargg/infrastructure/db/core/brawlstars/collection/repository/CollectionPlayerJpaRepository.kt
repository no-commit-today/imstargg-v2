package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import org.springframework.data.jpa.repository.JpaRepository

interface CollectionPlayerJpaRepository :
    JpaRepository<CollectionPlayerEntity, Long>,
    CollectionPlayerJpaRepositoryCustom {
    fun findAllByBrawlStarsTagIn(brawlStarsTags: Collection<String>): List<CollectionPlayerEntity>

    fun findTopByOrderByIdDesc(): CollectionPlayerEntity?
}
