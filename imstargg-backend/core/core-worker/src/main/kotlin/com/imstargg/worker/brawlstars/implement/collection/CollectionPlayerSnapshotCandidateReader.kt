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
    /**
     * 풀에서 ID 를 무작위로 [count] 번 뽑아 후보를 만든다. 풀에 없는 ID 는 빠져 [count] 보다 적을 수 있다.
     *
     * 후보는 [random] 으로 섞은 차례로 준다 — 고를 때 동률은 이 차례를 따르므로 ID 차례로 풀리지 않는다.
     */
    fun read(count: Int): List<CollectionPlayerSnapshotCandidate> {
        val maxId = collectionPlayerRepository.findTopByOrderByIdDesc()?.id ?: return emptyList()
        val ids = (1..count).map { random.nextLong(1, maxId + 1) }.toSet()
        val players = collectionPlayerRepository.findAllById(ids)
        if (players.isEmpty()) return emptyList()
        val receivedAtById =
            collectionPlayerSnapshotRepository
                .findAllByCollectionPlayerIdIn(players.map { it.id!! })
                .associate { it.collectionPlayerId to it.receivedAt }
        return players
            .map {
                CollectionPlayerSnapshotCandidate(
                    collectionPlayerId = it.id!!,
                    brawlStarsTag = it.brawlStarsTag,
                    receivedAt = receivedAtById[it.id],
                )
            }
            // DB 가 주는 차례는 정해져 있지 않으므로 ID 로 놓은 뒤 섞는다 — 차례가 random 으로만 정해진다
            .sortedBy { it.collectionPlayerId }
            .shuffled(random)
    }
}
