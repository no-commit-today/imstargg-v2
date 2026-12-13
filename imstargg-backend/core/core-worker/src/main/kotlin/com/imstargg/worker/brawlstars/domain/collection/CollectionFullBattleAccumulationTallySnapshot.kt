package com.imstargg.worker.brawlstars.domain.collection

/** [CollectionFullBattleAccumulationTally] 를 한 번 읽은 값. */
data class CollectionFullBattleAccumulationTallySnapshot(
    val ticks: Long,
    val skippedTicks: Long,
    val maintenanceTicks: Long,
    val firstReadShortageTicks: Long,
    val shortageTicks: Long,
    val failedTicks: Long,
    val requests: Long,
    val notFound: Long,
    val tooManyRequests: Long,
    val underMaintenance: Long,
    val failed: Long,
    val writeFailed: Long,
    val receivedBattles: Long,
    val unbuildableBattles: Long,
    val insertedBattles: Long,
    val retries: Long,
    val candidateIds: Long,
    val candidatePlayers: Long,
    val targetPlayers: Long,
) {
    val isEmpty: Boolean
        get() =
            ticks == 0L &&
                skippedTicks == 0L &&
                maintenanceTicks == 0L &&
                firstReadShortageTicks == 0L &&
                shortageTicks == 0L &&
                failedTicks == 0L &&
                requests == 0L &&
                notFound == 0L &&
                tooManyRequests == 0L &&
                underMaintenance == 0L &&
                failed == 0L &&
                writeFailed == 0L &&
                receivedBattles == 0L &&
                unbuildableBattles == 0L &&
                insertedBattles == 0L &&
                retries == 0L &&
                candidateIds == 0L &&
                candidatePlayers == 0L &&
                targetPlayers == 0L
}
