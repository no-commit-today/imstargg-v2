package com.imstargg.worker.brawlstars.domain.collection

/** [CollectionBattleAccumulationTally] 를 한 번 읽은 값. */
data class CollectionBattleAccumulationTallySnapshot(
    val ticks: Long,
    val firstReadShortageTicks: Long,
    val shortageTicks: Long,
    val maintenanceTicks: Long,
    val requests: Long,
    val notFound: Long,
    val tooManyRequests: Long,
    val underMaintenance: Long,
    val failed: Long,
    val insertedBattles: Long,
    val candidateIds: Long,
    val candidatePlayers: Long,
    val targetPlayers: Long,
) {
    val isEmpty: Boolean
        get() =
            ticks == 0L &&
                firstReadShortageTicks == 0L &&
                shortageTicks == 0L &&
                maintenanceTicks == 0L &&
                requests == 0L &&
                notFound == 0L &&
                tooManyRequests == 0L &&
                underMaintenance == 0L &&
                failed == 0L &&
                insertedBattles == 0L &&
                candidateIds == 0L &&
                candidatePlayers == 0L &&
                targetPlayers == 0L
}
