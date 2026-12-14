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
     * 풀에서 ID 를 무작위로 [idCount] 번 골라 표시된 줄만 후보로 준다. 상태는 가리지 않는다.
     * 표시 없는 줄이 스냅샷에 들어가면 백분위의 모집단이 바뀌므로, 받은 시각도 표시된 줄의 ID 로만 읽는다.
     *
     * 후보의 차례는 [CollectionPlayerCandidateReader] 가 섞은 차례 그대로다 — 고를 때 동률은 이 차례를 따른다.
     */
    fun read(idCount: Int): CollectionPlayerSnapshotCandidateRead {
        val read = candidateReader.read(idCount)
        val players = read.players.filter { it.statsTarget }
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
