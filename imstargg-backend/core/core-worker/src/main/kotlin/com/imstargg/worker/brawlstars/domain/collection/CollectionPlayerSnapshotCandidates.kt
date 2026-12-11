package com.imstargg.worker.brawlstars.domain.collection

object CollectionPlayerSnapshotCandidates {
    private val order =
        compareBy<CollectionPlayerSnapshotCandidate> { it.receivedAt != null }
            .thenBy { it.receivedAt }
            .thenBy { it.collectionPlayerId }

    /** 스냅샷이 없는 것을 먼저, 그다음 받은 시각이 이른 것부터 [count] 개. 같으면 ID 가 작은 것부터. */
    fun pick(
        candidates: List<CollectionPlayerSnapshotCandidate>,
        count: Int,
    ): List<CollectionPlayerSnapshotCandidate> = candidates.sortedWith(order).take(count)
}
