package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import java.time.Instant

/**
 * 백분위 값 한 줄. 엔티티가 아니어서 영속성 컨텍스트에 오르지 않는다.
 */
data class PlayerPercentileValueRow(
    val collectionPlayerId: Long,
    val receivedAt: Instant,
    val result: CollectionPlayerSnapshotResult,
    val trophies: Int?,
    val highestTrophies: Int?,
    val expLevel: Int?,
    val brawlerCount: Int?,
    val victories3vs3: Int?,
    val victoriesSolo: Int?,
    val victoriesDuo: Int?,
    val rankedSeasonId: Int?,
    val rankedRank: Int?,
    val rankedElo: Int?,
    val highestSeasonRankedElo: Int?,
    val brawlerTrophies: Map<Long, Int>?,
)
