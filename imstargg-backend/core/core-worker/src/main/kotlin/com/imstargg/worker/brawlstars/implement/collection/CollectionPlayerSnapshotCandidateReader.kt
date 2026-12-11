package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import org.springframework.stereotype.Component
import kotlin.random.Random

@Component
class CollectionPlayerSnapshotCandidateReader(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val collectionPlayerSnapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val random: Random,
) {
    /** 풀에서 ID 를 무작위로 [count] 번 뽑아 후보를 만든다. 풀에 없는 ID 는 빠져 [count] 보다 적을 수 있다. */
    fun read(count: Int): List<CollectionPlayerSnapshotCandidate> {
        val maxId = collectionPlayerRepository.findTopByOrderByIdDesc()?.id ?: return emptyList()
        val ids = (1..count).map { random.nextLong(1, maxId + 1) }.toSet()
        val players = collectionPlayerRepository.findAllById(ids)
        val receivedAtById =
            collectionPlayerSnapshotRepository
                .findAllByCollectionPlayerIdIn(players.map { it.id!! })
                .associate { it.collectionPlayerId to it.receivedAt }
        return players.map {
            CollectionPlayerSnapshotCandidate(
                collectionPlayerId = it.id!!,
                brawlStarsTag = it.brawlStarsTag,
                receivedAt = receivedAtById[it.id],
            )
        }
    }
}
