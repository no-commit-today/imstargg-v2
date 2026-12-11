package com.imstargg.worker.brawlstars.domain.collection

import java.time.Instant

/**
 * 스냅샷 줄을 쓴 결과. [previousReceivedAt] 은 이번에 쓰기 전 줄의 받은 시각이고, 줄을 새로 넣었으면 null 이다.
 */
data class CollectionPlayerSnapshotWrite(
    val inserted: Boolean,
    val previousReceivedAt: Instant?,
)
