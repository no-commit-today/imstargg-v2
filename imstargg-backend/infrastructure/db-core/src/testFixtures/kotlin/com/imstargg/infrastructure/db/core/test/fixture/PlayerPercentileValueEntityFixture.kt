package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import java.time.Instant

class PlayerPercentileValueEntityFixture {
    private var collectionPlayerId: Long = 1L
    private var receivedAt: Instant = Instant.parse("2026-12-11T00:00:00Z")
    private var result: CollectionPlayerSnapshotResult = CollectionPlayerSnapshotResult.FOUND
    private var brawlerTrophies: Map<Long, Int>? = mapOf(16000000L to 512, 16000001L to 0)

    companion object {
        fun aPlayerPercentileValueEntity() = PlayerPercentileValueEntityFixture()
    }

    fun withCollectionPlayerId(value: Long) = apply { collectionPlayerId = value }

    fun withReceivedAt(value: Instant) = apply { receivedAt = value }

    fun withResult(value: CollectionPlayerSnapshotResult) = apply { result = value }

    fun withBrawlerTrophies(value: Map<Long, Int>?) = apply { brawlerTrophies = value }

    fun buildRow() =
        PlayerPercentileValueRow(
            collectionPlayerId = collectionPlayerId,
            receivedAt = receivedAt,
            result = result,
            trophies = 54000,
            highestTrophies = 60000,
            expLevel = 300,
            brawlerCount = 100,
            victories3vs3 = 20000,
            victoriesSolo = 3000,
            victoriesDuo = 4000,
            rankedSeasonId = 9,
            rankedRank = 18,
            rankedElo = 1800,
            highestSeasonRankedElo = 1900,
            brawlerTrophies = brawlerTrophies,
        )

    fun build() = PlayerPercentileValueEntity.from(buildRow())
}
