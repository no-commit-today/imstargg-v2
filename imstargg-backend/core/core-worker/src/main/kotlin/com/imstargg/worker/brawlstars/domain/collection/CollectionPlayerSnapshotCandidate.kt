package com.imstargg.worker.brawlstars.domain.collection

import java.time.Instant

/** [receivedAt] 이 null 이면 아직 스냅샷을 받지 않았다. */
data class CollectionPlayerSnapshotCandidate(
    val collectionPlayerId: Long,
    val brawlStarsTag: String,
    val receivedAt: Instant?,
)
