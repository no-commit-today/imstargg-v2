package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.core.enums.PlayerEmptyAccountPolicy
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import java.time.Instant

/**
 * [PlayerPercentileValueSyncer] 의 한 번의 옮기기 동안 세어 둔 수와 다음 쪽의 시작 키. 스레드 안전하지 않다.
 *
 * 구성(있는 계정 · 없는 태그 · 빈 계정 · 보유 브롤러 수)은 쓴 줄(넣은 줄 + 고친 줄)에서만 센다.
 */
internal class PlayerPercentileSyncTally(
    startReceivedAt: Instant,
) {
    var startReceivedAt = startReceivedAt
        private set
    var startCollectionPlayerId = 0L
        private set
    var lastReceivedAt: Instant? = null
        private set
    var readCount = 0L
        private set
    var insertedCount = 0L
        private set
    var updatedCount = 0L
        private set
    var skippedCount = 0L
        private set
    var foundCount = 0L
        private set
    var notFoundCount = 0L
        private set
    var emptyAccountCount = 0L
        private set
    var brawlerCountSum = 0L
        private set

    /** 줄은 (받은 시각, ID) 차례로 오므로 마지막에 읽은 줄이 다음 쪽의 시작 키이고 가장 늦은 받은 시각이다. */
    fun read(row: PlayerPercentileValueRow) {
        readCount++
        startReceivedAt = row.receivedAt
        startCollectionPlayerId = row.collectionPlayerId
        lastReceivedAt = row.receivedAt
    }

    fun inserted(row: PlayerPercentileValueRow) {
        insertedCount++
        written(row)
    }

    fun updated(row: PlayerPercentileValueRow) {
        updatedCount++
        written(row)
    }

    fun skipped() {
        skippedCount++
    }

    /** 빈 계정은 있는 계정의 줄에서만 가린다. 값이 없는 열은 다시 세기처럼 0 으로 본다. */
    private fun written(row: PlayerPercentileValueRow) {
        when (row.result) {
            CollectionPlayerSnapshotResult.NOT_FOUND -> notFoundCount++
            CollectionPlayerSnapshotResult.FOUND -> {
                foundCount++
                brawlerCountSum += row.brawlerCount ?: 0
                val isEmptyAccount =
                    PlayerEmptyAccountPolicy.isEmpty(
                        trophies = row.trophies ?: 0,
                        highestTrophies = row.highestTrophies ?: 0,
                        expLevel = row.expLevel ?: 0,
                        brawlerCount = row.brawlerCount ?: 0,
                        victories3vs3 = row.victories3vs3 ?: 0,
                        victoriesSolo = row.victoriesSolo ?: 0,
                        victoriesDuo = row.victoriesDuo ?: 0,
                    )
                if (isEmptyAccount) emptyAccountCount++
            }
        }
    }
}
