package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate
import org.springframework.stereotype.Component

@Component
class CollectionPlayerSnapshotCandidateReader(
    private val candidateReader: CollectionPlayerCandidateReader,
    private val collectionPlayerSnapshotRepository: CollectionPlayerSnapshotJpaRepository,
) {
    /**
     * 풀에서 ID 를 무작위로 [idCount] 번 골라 줄이 있는 것을 모두 후보로 준다. 상태는 가리지 않는다.
     * 표시를 가리지 않는다. 백분위의 모집단은 풀 전체이고, 표시에 따라 받는 규칙이 다르면 표시가 켜진 계정이
     * 창에 몰려 가중으로도 풀리지 않는다.
     *
     * 후보의 차례는 [CollectionPlayerCandidateReader] 가 섞은 차례 그대로다 — 고를 때 동률은 이 차례를 따른다.
     */
    fun read(idCount: Int): CollectionPlayerSnapshotCandidateRead {
        val read = candidateReader.read(idCount)
        val players = read.players
        if (players.isEmpty()) return CollectionPlayerSnapshotCandidateRead(idCount = read.idCount, candidates = emptyList())
        val receivedAtById =
            collectionPlayerSnapshotRepository
                .findAllByCollectionPlayerIdIn(players.map { it.id!! })
                .associate { it.collectionPlayerId to it.receivedAt }
        val candidates =
            players.map {
                CollectionPlayerSnapshotCandidate(
                    collectionPlayerId = it.id!!,
                    brawlStarsTag = it.brawlStarsTag,
                    receivedAt = receivedAtById[it.id],
                )
            }
        return CollectionPlayerSnapshotCandidateRead(idCount = read.idCount, candidates = candidates)
    }
}
