package com.imstargg.batch.statistics.measure

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import java.time.Instant

/**
 * 측정 자료의 계정 하나. [PlayerPercentileMeasureValueGenerator] 가 ID 로 정해 만든다.
 *
 * @property brawlerIds 가진 브롤러의 ID. [brawlerTrophies] 와 같은 차례다. 없는 태그면 null.
 */
class PlayerPercentileMeasureAccount(
    val collectionPlayerId: Long,
    val result: CollectionPlayerSnapshotResult,
    val trophies: Int?,
    val highestTrophies: Int?,
    val expLevel: Int?,
    val victories3vs3: Int?,
    val victoriesSolo: Int?,
    val victoriesDuo: Int?,
    val rankedSeasonId: Int?,
    val rankedRank: Int?,
    val rankedElo: Int?,
    val highestSeasonRankedElo: Int?,
    val brawlerIds: LongArray?,
    val brawlerTrophies: IntArray?,
) {
    val brawlerCount: Int? get() = brawlerIds?.size

    /** 엔티티의 트로피 묶음과 같은 JSON. 브롤러 ID 를 문자열 키로, 트로피를 수로 둔다. jsonb 가 키 차례를 다시 정한다. */
    fun brawlerTrophiesJson(): String? {
        val ids = brawlerIds ?: return null
        val trophies = brawlerTrophies!!
        val json = StringBuilder(ids.size * 16 + 2).append('{')
        for (i in ids.indices) {
            if (i > 0) json.append(',')
            json
                .append('"')
                .append(ids[i])
                .append("\":")
                .append(trophies[i])
        }
        return json.append('}').toString()
    }

    fun toRow(
        collectionPlayerId: Long,
        receivedAt: Instant,
    ): PlayerPercentileValueRow =
        PlayerPercentileValueRow(
            collectionPlayerId = collectionPlayerId,
            receivedAt = receivedAt,
            result = result,
            trophies = trophies,
            highestTrophies = highestTrophies,
            expLevel = expLevel,
            brawlerCount = brawlerCount,
            victories3vs3 = victories3vs3,
            victoriesSolo = victoriesSolo,
            victoriesDuo = victoriesDuo,
            rankedSeasonId = rankedSeasonId,
            rankedRank = rankedRank,
            rankedElo = rankedElo,
            highestSeasonRankedElo = highestSeasonRankedElo,
            brawlerTrophies = brawlerIds?.indices?.associate { brawlerIds[it] to brawlerTrophies!![it] },
        )
}
