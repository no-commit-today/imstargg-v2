package com.imstargg.api.brawlstars.implement.collection

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.support.CacheNames
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import org.springframework.cache.annotation.Cacheable
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
class CollectionEventModeRepository(
    private val collectionEventModeJpaRepository: CollectionEventModeJpaRepository,
) {
    @Cacheable(cacheNames = [CacheNames.COLLECTION_EVENT_MODE], key = "'all'")
    @Transactional(readOnly = true)
    fun findAll(): CollectionEventModeTypes =
        CollectionEventModeTypes(
            collectionEventModeJpaRepository
                .findAll()
                .associate { BrawlStarsId(it.eventModeBrawlStarsId) to it.type },
        )
}
