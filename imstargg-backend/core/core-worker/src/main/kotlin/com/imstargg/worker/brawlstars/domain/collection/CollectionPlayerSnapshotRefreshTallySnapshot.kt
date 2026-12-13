package com.imstargg.worker.brawlstars.domain.collection

/** [CollectionPlayerSnapshotRefreshTally] 를 한 번 읽은 값. */
data class CollectionPlayerSnapshotRefreshTallySnapshot(
    val fetched: Long,
    val notFound: Long,
    val underMaintenance: Long,
    val failed: Long,
    val writeFailed: Long,
    val inserted: Long,
    val updated: Long,
    val rewrittenWithin7Days: Long,
    val candidateIds: Long,
    val candidates: Long,
    val unfetchedCandidates: Long,
    val skippedTicks: Long,
    val maintenanceTicks: Long,
) {
    val isEmpty: Boolean
        get() =
            fetched == 0L &&
                notFound == 0L &&
                underMaintenance == 0L &&
                failed == 0L &&
                writeFailed == 0L &&
                inserted == 0L &&
                updated == 0L &&
                rewrittenWithin7Days == 0L &&
                candidateIds == 0L &&
                candidates == 0L &&
                unfetchedCandidates == 0L &&
                skippedTicks == 0L &&
                maintenanceTicks == 0L
}
