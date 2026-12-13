package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import java.time.Instant

interface CollectionPlayerSnapshotJpaRepositoryCustom {
    /** `(received_at, id)` 순으로 `(receivedAt, collectionPlayerId)` 보다 뒤에 있는 줄을 `limit` 개 읽는다. 없는 태그로 표시된 줄도 준다. */
    fun findAllAfter(
        receivedAt: Instant,
        collectionPlayerId: Long,
        limit: Long,
    ): List<CollectionPlayerSnapshotEntity>
}
