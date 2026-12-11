package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import java.time.Instant

interface CollectionPlayerSnapshotReceivedAt {
    val collectionPlayerId: Long
    val receivedAt: Instant
}
