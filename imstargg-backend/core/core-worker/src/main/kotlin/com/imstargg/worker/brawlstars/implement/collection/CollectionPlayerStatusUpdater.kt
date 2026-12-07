package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
class CollectionPlayerStatusUpdater(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
) {
    @Transactional
    fun markBattleLogUnavailable(collectionPlayerId: Long) {
        collectionPlayerRepository.findById(collectionPlayerId).orElse(null)?.markBattleLogUnavailable()
    }
}
