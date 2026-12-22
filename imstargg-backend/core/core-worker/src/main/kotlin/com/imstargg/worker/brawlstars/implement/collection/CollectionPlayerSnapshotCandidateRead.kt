package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotCandidate

/**
 * @property idCount 고른 ID 의 수(중복을 뺀 뒤). 줄이 없는 ID 도 든다
 * @property candidates 그 가운데 풀에 줄이 있던 것. 표시와 상태는 가리지 않는다
 */
data class CollectionPlayerSnapshotCandidateRead(
    val idCount: Int,
    val candidates: List<CollectionPlayerSnapshotCandidate>,
)
